import { Injectable } from '@nestjs/common'
import { ApiException } from '../common/api-exception'
import { queryDate, queryString, type RawQuery } from '../common/paging'
import type { AuditFn } from '../common/types'
import { PrismaService } from '../prisma/prisma.service'
import type { EffectivePrice } from './catalog.mapper'
import type { GroupPriceDto, ProductPriceDto } from './dto/catalog.dto'

const rial = (n: number) => `${n.toLocaleString('fa-IR')} ریال`

@Injectable()
export class PricesService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Effective price per kg of each product at `at` (default now): the latest product-specific price when it has one,
   * otherwise the latest price of its group. Products without any price are missing from the map.
   */
  async resolve(products: readonly { id: string; groupId: string }[], at: Date = new Date()) {
    const result = new Map<string, EffectivePrice>()
    if (products.length === 0) return result

    const productIds = products.map((p) => p.id)
    const groupIds = [...new Set(products.map((p) => p.groupId))]
    const orderBy = [{ effectiveAt: 'desc' as const }, { id: 'desc' as const }]
    const [productEntries, groupEntries] = await Promise.all([
      this.prisma.priceEntry.findMany({
        where: { scope: 'PRODUCT', productId: { in: productIds }, effectiveAt: { lte: at } },
        orderBy,
        distinct: ['productId'],
      }),
      this.prisma.priceEntry.findMany({
        where: { scope: 'GROUP', groupId: { in: groupIds }, effectiveAt: { lte: at } },
        orderBy,
        distinct: ['groupId'],
      }),
    ])
    const byProduct = new Map(productEntries.map((e) => [e.productId, e]))
    const byGroup = new Map(groupEntries.map((e) => [e.groupId, e]))

    for (const product of products) {
      const own = byProduct.get(product.id)
      if (own && own.pricePerKg !== null) {
        result.set(product.id, { pricePerKg: own.pricePerKg, source: 'PRODUCT', effectiveAt: own.effectiveAt })
        continue
      }
      const group = byGroup.get(product.groupId)
      if (group && group.pricePerKg !== null) {
        result.set(product.id, { pricePerKg: group.pricePerKg, source: 'GROUP', effectiveAt: group.effectiveAt })
      }
    }
    return result
  }

  /**
   * Effective price changes of a product over `?days=` (default 30, max 365) or `?from=&to=`.
   * Returns the points where the effective price changed, plus a point at the start and at the end of the period.
   */
  async history(productId: string, query: RawQuery) {
    const product = await this.prisma.product.findUnique({ where: { id: productId } })
    if (!product) throw new ApiException(404, 'کالا یافت نشد')

    const to = queryDate(query, 'to') ?? new Date()
    const days = Math.min(Math.max(Math.floor(Number(queryString(query, 'days'))) || 30, 1), 365)
    const from = queryDate(query, 'from') ?? new Date(to.getTime() - days * 24 * 60 * 60 * 1000)

    const entries = await this.prisma.priceEntry.findMany({
      where: {
        effectiveAt: { lte: to },
        OR: [
          { scope: 'PRODUCT', productId },
          { scope: 'GROUP', groupId: product.groupId },
        ],
      },
      orderBy: [{ effectiveAt: 'asc' }, { id: 'asc' }],
    })

    let group: number | null = null
    let own: number | null = null
    let previous: number | null = null
    // kind: 'change' = a real price change, 'start' = the price valid when the period began, 'end' = the period end marker.
    const points: { at: Date; pricePerKg: number; source: 'PRODUCT' | 'GROUP'; kind: 'start' | 'change' | 'end' }[] = []
    for (const entry of entries) {
      if (entry.scope === 'GROUP') group = entry.pricePerKg
      else own = entry.pricePerKg
      const effective = own ?? group
      if (effective === null || effective === previous) continue
      previous = effective
      const source = own !== null ? ('PRODUCT' as const) : ('GROUP' as const)
      if (entry.effectiveAt >= from) points.push({ at: entry.effectiveAt, pricePerKg: effective, source, kind: 'change' })
      else if (points.length === 0 || points[0].at > from) {
        // The price that was valid when the period started.
        points.length = 0
        points.push({ at: from, pricePerKg: effective, source, kind: 'start' })
      }
    }
    if (points.length > 0) {
      const last = points[points.length - 1]
      points.push({ at: to, pricePerKg: last.pricePerKg, source: last.source, kind: 'end' })
    }
    return { product: { id: product.id, name: product.name }, from, to, points }
  }

  async setGroupPrice(dto: GroupPriceDto, userId: string, audit: AuditFn) {
    const group = await this.prisma.productGroup.findUnique({ where: { id: dto.groupId } })
    if (!group) throw ApiException.validation({ groupId: 'گروه کالای انتخاب‌شده وجود ندارد' })
    await this.prisma.priceEntry.create({
      data: { scope: 'GROUP', groupId: group.id, pricePerKg: dto.pricePerKg, createdById: userId },
    })
    audit({ summary: `ثبت قیمت گروه «${group.name}»: ${rial(dto.pricePerKg)} به‌ازای هر کیلوگرم`, entityId: group.id })
  }

  async setProductPrice(dto: ProductPriceDto, userId: string, audit: AuditFn) {
    const product = await this.prisma.product.findUnique({ where: { id: dto.productId } })
    if (!product) throw ApiException.validation({ productId: 'کالای انتخاب‌شده وجود ندارد' })
    const pricePerKg = dto.pricePerKg ?? null
    await this.prisma.priceEntry.create({
      data: { scope: 'PRODUCT', productId: product.id, pricePerKg, createdById: userId },
    })
    audit({
      summary:
        pricePerKg === null
          ? `حذف قیمت اختصاصی کالای «${product.name}» (بازگشت به قیمت گروه)`
          : `ثبت قیمت کالای «${product.name}»: ${rial(pricePerKg)} به‌ازای هر کیلوگرم`,
      entityId: product.id,
    })
  }
}
