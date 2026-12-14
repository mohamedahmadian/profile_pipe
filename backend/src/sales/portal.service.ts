import { Injectable } from '@nestjs/common'
import { ApiException } from '../common/api-exception'
import { PricesService } from '../catalog/prices.service'
import { fileUrl } from '../common/constants'
import type { AuditFn, AuthUser } from '../common/types'
import { PrismaService } from '../prisma/prisma.service'
import { normalizePhone } from '../sms/phone'
import type { DriverInputDto } from './dto/order.dto'
import { OrdersService } from './orders.service'
import { ORDER_STATUS_TITLES } from './sales.constants'

const toDriverDto = (d: { id: string; name: string; nationalId: string | null; phone: string; plate: string; vehicleType: string | null }) => ({
  id: d.id,
  name: d.name,
  nationalId: d.nationalId,
  phone: d.phone,
  plate: d.plate,
  vehicleType: d.vehicleType,
})

/** Customer-panel backend: everything is scoped to the customer linked to the signed-in user. */
@Injectable()
export class PortalService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly prices: PricesService,
    private readonly orders: OrdersService,
  ) {}

  async customerOf(user: AuthUser) {
    const customer = await this.prisma.customer.findUnique({ where: { userId: user.id } })
    if (!customer) throw new ApiException(403, 'حساب کاربری شما به هیچ مشتری متصل نیست؛ با واحد فروش تماس بگیرید')
    if (!customer.isActive) throw new ApiException(403, 'حساب مشتری شما غیرفعال است')
    return customer
  }

  async me(user: AuthUser) {
    const customer = await this.customerOf(user)
    return {
      id: customer.id,
      type: customer.type,
      name: customer.name,
      phone: customer.phone,
      balance: await this.orders.customerBalance(this.prisma, customer.id),
    }
  }

  async ledger(user: AuthUser) {
    const customer = await this.customerOf(user)
    return this.orders.customerLedger(customer.id)
  }

  /** Summary shown on the buyer dashboard: totals, status split, weekly trend, top products and items that need action. */
  async dashboard(user: AuthUser) {
    const customer = await this.customerOf(user)
    const now = Date.now()
    const WEEK_MS = 7 * 24 * 60 * 60 * 1000
    const WEEKS = 8

    const [orders, items, driverCount, balance] = await Promise.all([
      this.prisma.order.findMany({
        where: { customerId: customer.id },
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          number: true,
          status: true,
          payableAmount: true,
          finalPayable: true,
          approxWeightKg: true,
          actualWeightKg: true,
          createdAt: true,
          priceExpiresAt: true,
          drivers: { select: { status: true } },
        },
      }),
      this.prisma.orderItem.findMany({
        where: { order: { customerId: customer.id, status: { not: 'CANCELED' } } },
        select: { productId: true, productName: true, bundleCount: true, approxWeightKg: true, actualWeightKg: true, approxAmount: true, finalAmount: true },
      }),
      this.prisma.driver.count({ where: { customerId: customer.id } }),
      this.orders.customerBalance(this.prisma, customer.id),
    ])

    const amountOf = (o: (typeof orders)[number]) => (o.finalPayable ?? o.payableAmount).toNumber()
    const weightOf = (o: (typeof orders)[number]) => (o.actualWeightKg ?? o.approxWeightKg).toNumber()
    const valid = orders.filter((o) => o.status !== 'CANCELED')
    const isActive = (s: string) => s !== 'COMPLETED' && s !== 'CANCELED'

    const byStatus = Object.entries(ORDER_STATUS_TITLES)
      .map(([status, title]) => ({ status, title, count: orders.filter((o) => o.status === status).length }))
      .filter((s) => s.count > 0)

    const weekly = Array.from({ length: WEEKS }, (_, i) => ({
      from: new Date(now - (WEEKS - i) * WEEK_MS).toISOString(),
      orders: 0,
      amount: 0,
    }))
    for (const o of valid) {
      const age = Math.floor((now - o.createdAt.getTime()) / WEEK_MS)
      if (age >= 0 && age < WEEKS) {
        const bucket = weekly[WEEKS - 1 - age]
        bucket.orders += 1
        bucket.amount += amountOf(o)
      }
    }

    const productMap = new Map<string, { productId: string; name: string; bundleCount: number; weightKg: number; amount: number }>()
    for (const i of items) {
      const row = productMap.get(i.productId) ?? { productId: i.productId, name: i.productName, bundleCount: 0, weightKg: 0, amount: 0 }
      row.bundleCount += i.bundleCount
      row.weightKg += (i.actualWeightKg ?? i.approxWeightKg).toNumber()
      row.amount += (i.finalAmount ?? i.approxAmount).toNumber()
      productMap.set(i.productId, row)
    }
    const topProducts = [...productMap.values()].sort((a, b) => b.amount - a.amount).slice(0, 5)

    // Remaining amounts of the orders that wait for a payment.
    const payable = orders.filter((o) => o.status === 'AWAITING_PAYMENT' || o.status === 'AWAITING_SETTLEMENT')
    const paid = await this.prisma.payment.groupBy({
      by: ['orderId'],
      where: { orderId: { in: payable.map((o) => o.id) }, status: 'APPROVED' },
      _sum: { amount: true },
    })
    const paidOf = (id: string) => paid.find((p) => p.orderId === id)?._sum.amount?.toNumber() ?? 0

    const attention: { kind: 'PAY' | 'DRIVER' | 'SETTLE'; orderId: string; orderNumber: number; amount: number | null; expiresAt: Date | null }[] = []
    for (const o of orders) {
      if (o.status === 'AWAITING_PAYMENT') {
        attention.push({ kind: 'PAY', orderId: o.id, orderNumber: o.number, amount: Math.max(0, amountOf(o) - paidOf(o.id)), expiresAt: o.priceExpiresAt })
      } else if ((o.status === 'REMITTANCE_ISSUED' || o.status === 'LOADING') && !o.drivers.some((d) => d.status === 'APPROVED')) {
        attention.push({ kind: 'DRIVER', orderId: o.id, orderNumber: o.number, amount: null, expiresAt: null })
      } else if (o.status === 'AWAITING_SETTLEMENT') {
        const remaining = amountOf(o) - paidOf(o.id)
        if (remaining > 0) attention.push({ kind: 'SETTLE', orderId: o.id, orderNumber: o.number, amount: remaining, expiresAt: null })
      }
    }

    const recentFrom = now - 30 * 24 * 60 * 60 * 1000
    const last30 = valid.filter((o) => o.createdAt.getTime() >= recentFrom)

    return {
      customer: { name: customer.name, balance },
      counts: {
        total: orders.length,
        active: orders.filter((o) => isActive(o.status)).length,
        completed: orders.filter((o) => o.status === 'COMPLETED').length,
        canceled: orders.filter((o) => o.status === 'CANCELED').length,
      },
      totals: {
        amount: valid.reduce((s, o) => s + amountOf(o), 0),
        weightKg: valid.reduce((s, o) => s + weightOf(o), 0),
        last30Amount: last30.reduce((s, o) => s + amountOf(o), 0),
        last30Orders: last30.length,
        firstOrderAt: orders.length ? orders[orders.length - 1].createdAt : null,
      },
      byStatus,
      weekly,
      topProducts,
      attention: attention.slice(0, 8),
      savedDrivers: driverCount,
    }
  }

  async products() {
    const products = await this.prisma.product.findMany({
      where: { isActive: true, group: { isActive: true } },
      include: { group: { select: { id: true, name: true, imageFileId: true } } },
      orderBy: [{ group: { name: 'asc' } }, { name: 'asc' }],
    })
    const priceMap = await this.prices.resolve(products)
    return products.map((p) => {
      const price = priceMap.get(p.id)
      return {
        id: p.id,
        name: p.name,
        groupId: p.group.id,
        groupName: p.group.name,
        groupImageUrl: fileUrl(p.group.imageFileId),
        dimensions: p.dimensions,
        piecesPerBundle: p.piecesPerBundle,
        bundleWeightKg: p.bundleWeightKg?.toNumber() ?? null,
        logoUrl: fileUrl(p.logoFileId),
        imageUrls: p.imageFileIds.map((fileId) => fileUrl(fileId) ?? ''),
        pricePerKg: price?.pricePerKg ?? null,
        priceEffectiveAt: price?.effectiveAt ?? null,
        orderable: Boolean(price && p.bundleWeightKg),
      }
    })
  }

  // ------------------------------------------------------------ drivers

  async listDrivers(user: AuthUser) {
    const customer = await this.customerOf(user)
    const drivers = await this.prisma.driver.findMany({
      where: { customerId: customer.id },
      orderBy: { createdAt: 'desc' },
    })
    return drivers.map(toDriverDto)
  }

  private normalizeDriver(dto: DriverInputDto) {
    const phone = normalizePhone(dto.phone)
    if (!phone || !/^09\d{9}$/.test(phone)) throw ApiException.validation({ phone: 'شماره موبایل معتبر نیست' })
    return {
      name: dto.name,
      nationalId: dto.nationalId ?? null,
      phone,
      plate: dto.plate,
      vehicleType: dto.vehicleType ?? null,
    }
  }

  async createDriver(user: AuthUser, dto: DriverInputDto, audit: AuditFn) {
    const customer = await this.customerOf(user)
    const driver = await this.prisma.driver.create({ data: { ...this.normalizeDriver(dto), customerId: customer.id } })
    audit({ summary: `افزودن راننده «${driver.name}» به لیست رانندگان`, entityId: driver.id })
    return toDriverDto(driver)
  }

  async updateDriver(user: AuthUser, id: string, dto: DriverInputDto, audit: AuditFn) {
    const customer = await this.customerOf(user)
    const existing = await this.prisma.driver.findFirst({ where: { id, customerId: customer.id } })
    if (!existing) throw new ApiException(404, 'راننده یافت نشد')
    audit({ summary: `ویرایش راننده «${existing.name}»`, entityId: id })
    return toDriverDto(await this.prisma.driver.update({ where: { id }, data: this.normalizeDriver(dto) }))
  }

  async removeDriver(user: AuthUser, id: string, audit: AuditFn) {
    const customer = await this.customerOf(user)
    const existing = await this.prisma.driver.findFirst({ where: { id, customerId: customer.id } })
    if (!existing) throw new ApiException(404, 'راننده یافت نشد')
    audit({ summary: `حذف راننده «${existing.name}» از لیست رانندگان`, entityId: id })
    await this.prisma.driver.delete({ where: { id } })
  }
}
