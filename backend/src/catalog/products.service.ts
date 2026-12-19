import { Injectable } from '@nestjs/common'
import type { Prisma } from '@prisma/client'
import { ApiException } from '../common/api-exception'
import { parsePageQuery, queryIds, queryString, resolveOrderBy, toPaged, wantsPaging, type RawQuery } from '../common/paging'
import type { AuditFn } from '../common/types'
import { FilesService } from '../files/files.service'
import { PrismaService } from '../prisma/prisma.service'
import { productInclude, toProductDto, type EffectivePrice } from './catalog.mapper'
import { ProductDto } from './dto/catalog.dto'
import { PricesService } from './prices.service'

type ProductRow = Prisma.ProductGetPayload<{ include: typeof productInclude }>

const fileIdsOf = (p: { logoFileId: string | null; imageFileIds: string[] }) =>
  p.logoFileId ? [p.logoFileId, ...p.imageFileIds] : [...p.imageFileIds]

@Injectable()
export class ProductsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly prices: PricesService,
    private readonly files: FilesService,
  ) {}

  /**
   * Optional `?groupId=`. Without `page` returns every product (pickers); with `page` a paged result.
   * `activeOnly` hides inactive products (pricing page, order wizard). `ids` returns those products.
   */
  async list(rawQuery: RawQuery, options: { activeOnly?: boolean } = {}) {
    const groupId = queryString(rawQuery, 'groupId')
    const ids = queryIds(rawQuery)
    const activeOnly = options.activeOnly || queryString(rawQuery, 'activeOnly') === 'true'
    const base: Prisma.ProductWhereInput = {
      ...(groupId ? { groupId } : {}),
      ...(ids ? { id: { in: ids } } : {}),
      ...(activeOnly ? { isActive: true, group: { isActive: true } } : {}),
    }

    if (ids || !wantsPaging(rawQuery)) {
      const products = await this.prisma.product.findMany({
        where: base,
        include: productInclude,
        orderBy: [{ group: { name: 'asc' } }, { name: 'asc' }],
      })
      return this.toDtos(products)
    }

    const query = parsePageQuery(rawQuery)
    const where: Prisma.ProductWhereInput = {
      ...base,
      ...(query.search
        ? {
            OR: [
              { name: { contains: query.search, mode: 'insensitive' } },
              { code: { contains: query.search, mode: 'insensitive' } },
              { group: { name: { contains: query.search, mode: 'insensitive' } } },
            ],
          }
        : {}),
    }
    const orderBy = resolveOrderBy<Prisma.ProductOrderByWithRelationInput>(
      query,
      {
        name: (dir) => ({ name: dir }),
        code: (dir) => ({ code: dir }),
        groupName: (dir) => ({ group: { name: dir } }),
        pieceWeightKg: (dir) => ({ pieceWeightKg: dir }),
        bundleWeightKg: (dir) => ({ bundleWeightKg: dir }),
        isActive: (dir) => ({ isActive: dir }),
      },
      { name: 'asc' },
      { id: 'asc' },
    )
    const [total, products] = await this.prisma.$transaction([
      this.prisma.product.count({ where }),
      this.prisma.product.findMany({ where, include: productInclude, orderBy, skip: query.skip, take: query.pageSize }),
    ])
    return toPaged(await this.toDtos(products), total, query)
  }

  async create(dto: ProductDto, audit: AuditFn) {
    await this.assertGroupExists(dto.groupId)
    const data = this.toData(dto)
    await this.assertFilesExist(fileIdsOf(data))
    const product = await this.prisma.product.create({ data, include: productInclude })
    audit({ summary: `ایجاد کالای «${product.name}» در گروه ${product.group.name}`, entityId: product.id })
    return (await this.toDtos([product]))[0]
  }

  async update(id: string, dto: ProductDto, audit: AuditFn) {
    const existing = await this.findOrThrow(id)
    audit({ summary: `ویرایش کالای «${existing.name}»` })
    await this.assertGroupExists(dto.groupId)
    const data = this.toData(dto)
    await this.assertFilesExist(fileIdsOf(data))
    const product = await this.prisma.product.update({ where: { id }, data, include: productInclude })

    // Pictures that were replaced or removed are no longer needed.
    const kept = new Set(fileIdsOf(data))
    await this.removeFiles(fileIdsOf(existing).filter((fileId) => !kept.has(fileId)))
    return (await this.toDtos([product]))[0]
  }

  async remove(id: string, audit: AuditFn) {
    const product = await this.findOrThrow(id)
    audit({ summary: `حذف کالای «${product.name}»` })
    await this.prisma.product.delete({ where: { id } })
    await this.removeFiles(fileIdsOf(product))
  }

  private async removeFiles(fileIds: string[]) {
    for (const fileId of fileIds) await this.files.remove(fileId)
  }

  private async assertFilesExist(fileIds: string[]) {
    if (fileIds.length === 0) return
    const found = await this.prisma.fileRecord.count({ where: { id: { in: fileIds } } })
    if (found !== fileIds.length) throw ApiException.validation({ imageFileIds: 'یکی از تصاویر انتخاب‌شده وجود ندارد' })
  }

  private async toDtos(products: ProductRow[]) {
    const prices = await this.prices.resolve(products.map((p) => ({ id: p.id, groupId: p.groupId })))
    return products.map((p) => toProductDto(p, prices.get(p.id) ?? (null as EffectivePrice | null)))
  }

  private toData(dto: ProductDto) {
    const logoFileId = dto.logoFileId ?? null
    // No duplicates, and the logo is not repeated among the extra pictures.
    const imageFileIds = [...new Set(dto.imageFileIds ?? [])].filter((fileId) => fileId !== logoFileId)
    return {
      logoFileId,
      imageFileIds,
      name: dto.name,
      groupId: dto.groupId,
      code: dto.code ?? null,
      dimensions: dto.dimensions ?? null,
      thicknessMm: dto.thicknessMm ?? null,
      lengthM: dto.lengthM ?? null,
      pieceWeightKg: dto.pieceWeightKg ?? null,
      piecesPerBundle: dto.piecesPerBundle ?? null,
      bundleWeightKg: dto.bundleWeightKg ?? null,
      isActive: dto.isActive,
    }
  }

  private async assertGroupExists(groupId: string) {
    if (!(await this.prisma.productGroup.findUnique({ where: { id: groupId } }))) {
      throw ApiException.validation({ groupId: 'گروه کالای انتخاب‌شده وجود ندارد' })
    }
  }

  private async findOrThrow(id: string) {
    const product = await this.prisma.product.findUnique({ where: { id }, include: productInclude })
    if (!product) throw new ApiException(404, 'کالا یافت نشد')
    return product
  }
}
