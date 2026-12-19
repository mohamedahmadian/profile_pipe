import { Injectable } from '@nestjs/common'
import type { Prisma } from '@prisma/client'
import { ApiException } from '../common/api-exception'
import { PricesService } from '../catalog/prices.service'
import { fileUrl } from '../common/constants'
import { parsePageQuery, queryDate, queryIds, queryString, resolveOrderBy, toPaged, wantsPaging, type RawQuery } from '../common/paging'
import type { AuditFn, AuthUser } from '../common/types'
import { PrismaService } from '../prisma/prisma.service'
import { normalizePhone } from '../sms/phone'
import type { DriverInputDto } from './dto/order.dto'
import { OrdersService } from './orders.service'
import { ORDER_STATUS_TITLES } from './sales.constants'

const portalProductInclude = { group: { select: { id: true, name: true, imageFileId: true } } } as const
type PortalProductRow = Prisma.ProductGetPayload<{ include: typeof portalProductInclude }>

const PAYMENT_STATUSES = ['PENDING', 'APPROVED', 'REJECTED'] as const
const PAYMENT_METHODS = ['RECEIPT', 'GATEWAY', 'CREDIT', 'CASH_CHEQUE'] as const

const toLatinDigits = (text: string) =>
  text.replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0)).replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))

const toDriverDto = (
  d: { id: string; name: string; nationalId: string | null; phone: string; plate: string; vehicleType: string | null },
  tripCount = 0,
) => ({
  id: d.id,
  name: d.name,
  nationalId: d.nationalId,
  phone: d.phone,
  plate: d.plate,
  vehicleType: d.vehicleType,
  tripCount,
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
      nationalId: customer.nationalId,
      economicCode: customer.economicCode,
      postalCode: customer.postalCode,
      address: customer.address,
      balance: await this.orders.customerBalance(this.prisma, customer.id),
    }
  }

  async ledger(user: AuthUser) {
    const customer = await this.customerOf(user)
    return this.orders.customerLedger(customer.id)
  }

  /** All payments of the signed-in buyer, across every order. */
  async listPayments(user: AuthUser, rawQuery: RawQuery) {
    const customer = await this.customerOf(user)
    const query = parsePageQuery(rawQuery)
    const and: Prisma.PaymentWhereInput[] = [{ order: { customerId: customer.id } }]

    const status = queryString(rawQuery, 'status')
    if (status && (PAYMENT_STATUSES as readonly string[]).includes(status)) and.push({ status: status as (typeof PAYMENT_STATUSES)[number] })

    const method = queryString(rawQuery, 'method')
    if (method && (PAYMENT_METHODS as readonly string[]).includes(method)) and.push({ method: method as (typeof PAYMENT_METHODS)[number] })

    const invoice = toLatinDigits(queryString(rawQuery, 'invoiceNumber') ?? '').replace(/[^\d]/g, '')
    if (invoice && invoice.length <= 9) and.push({ order: { number: Number(invoice) } })

    const from = queryDate(rawQuery, 'from')
    const to = queryDate(rawQuery, 'to')
    if (from) and.push({ createdAt: { gte: from } })
    if (to) and.push({ createdAt: { lte: to } })

    if (query.search) {
      const digits = toLatinDigits(query.search).replace(/[^\d]/g, '')
      const or: Prisma.PaymentWhereInput[] = [{ referenceNo: { contains: query.search, mode: 'insensitive' } }]
      if (digits) {
        or.push({ order: { remittanceNumber: { contains: digits } } })
        if (digits.length <= 9) or.push({ order: { number: Number(digits) } })
      }
      and.push({ OR: or })
    }

    const where: Prisma.PaymentWhereInput = { AND: and }
    const orderBy = resolveOrderBy<Prisma.PaymentOrderByWithRelationInput>(
      query,
      {
        createdAt: (dir) => ({ createdAt: dir }),
        amount: (dir) => ({ amount: dir }),
        orderNumber: (dir) => ({ order: { number: dir } }),
      },
      { createdAt: 'desc' },
      { id: 'asc' },
    )
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.payment.count({ where }),
      this.prisma.payment.findMany({
        where,
        orderBy,
        skip: query.skip,
        take: query.pageSize,
        include: { order: { select: { id: true, number: true, remittanceNumber: true, payableAmount: true, finalPayable: true } } },
      }),
    ])
    return toPaged(
      rows.map((p) => ({
        id: p.id,
        orderId: p.orderId,
        orderNumber: p.order.number,
        remittanceNumber: p.order.remittanceNumber,
        orderPayable: (p.order.finalPayable ?? p.order.payableAmount).toNumber(),
        kind: p.kind,
        method: p.method,
        amount: p.amount.toNumber(),
        status: p.status,
        referenceNo: p.referenceNo,
        receiptUrl: fileUrl(p.receiptFileId),
        description: p.description,
        reviewNote: p.reviewNote,
        createdAt: p.createdAt,
      })),
      total,
      query,
    )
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

  /** Active groups that currently have at least one active product (store filter chips). */
  async productGroups() {
    return this.prisma.productGroup.findMany({
      where: { isActive: true, products: { some: { isActive: true } } },
      select: { id: true, name: true },
      orderBy: { name: 'asc' },
    })
  }

  /**
   * Without `page` returns every active product (dashboard, detail).
   * With `page` returns a paged store/wizard list; optional `search` and `groupId`.
   * With `ids` returns those active products (cart / edit lookup).
   */
  async products(rawQuery: RawQuery = {}) {
    const groupId = queryString(rawQuery, 'groupId')
    const ids = queryIds(rawQuery)
    const base: Prisma.ProductWhereInput = {
      isActive: true,
      group: { isActive: true },
      ...(groupId ? { groupId } : {}),
      ...(ids ? { id: { in: ids } } : {}),
    }

    if (ids || !wantsPaging(rawQuery)) {
      const products = await this.prisma.product.findMany({
        where: base,
        include: portalProductInclude,
        orderBy: [{ group: { name: 'asc' } }, { name: 'asc' }],
      })
      return this.toPortalProducts(products)
    }

    const query = parsePageQuery(rawQuery)
    const where: Prisma.ProductWhereInput = {
      ...base,
      ...(query.search
        ? {
            OR: [
              { name: { contains: query.search, mode: 'insensitive' } },
              { group: { name: { contains: query.search, mode: 'insensitive' } } },
            ],
          }
        : {}),
    }
    const [total, products] = await this.prisma.$transaction([
      this.prisma.product.count({ where }),
      this.prisma.product.findMany({
        where,
        include: portalProductInclude,
        orderBy: [{ group: { name: 'asc' } }, { name: 'asc' }, { id: 'asc' }],
        skip: query.skip,
        take: query.pageSize,
      }),
    ])
    return toPaged(await this.toPortalProducts(products), total, query)
  }

  private async toPortalProducts(products: PortalProductRow[]) {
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

  /** Performance of the buyer's drivers in the selected period: trips, review results, weight and ranking. */
  async driverReports(user: AuthUser, rawQuery: RawQuery) {
    const customer = await this.customerOf(user)
    const DAY = 24 * 60 * 60 * 1000
    const to = queryDate(rawQuery, 'to') ?? new Date()
    const from = queryDate(rawQuery, 'from') ?? new Date(to.getTime() - 30 * DAY)
    const tehranDay = (d: Date) => d.toLocaleDateString('en-CA', { timeZone: 'Asia/Tehran' })

    const [saved, assignments] = await Promise.all([
      this.prisma.driver.findMany({ where: { customerId: customer.id }, orderBy: { name: 'asc' } }),
      this.prisma.orderDriver.findMany({
        where: { createdAt: { gte: from, lte: to }, order: { customerId: customer.id } },
        include: { order: { select: { id: true, status: true, actualWeightKg: true, approxWeightKg: true } } },
        orderBy: { createdAt: 'asc' },
      }),
    ])

    type Row = {
      id: string | null
      name: string
      plate: string
      phone: string
      vehicleType: string | null
      trips: number
      approved: number
      rejected: number
      pending: number
      completed: number
      active: number
      weightKg: number
      lastAt: Date | null
      tripOrders: Set<string>
      completedOrders: Set<string>
      activeOrders: Set<string>
    }

    const keyOf = (driverId: string | null, plate: string, phone: string) => driverId ?? `guest:${plate}|${phone}`
    const rows = new Map<string, Row>()
    const ensure = (partial: { id: string | null; name: string; plate: string; phone: string; vehicleType: string | null }) => {
      const key = keyOf(partial.id, partial.plate, partial.phone)
      const existing = rows.get(key)
      if (existing) return existing
      const row: Row = {
        ...partial,
        trips: 0,
        approved: 0,
        rejected: 0,
        pending: 0,
        completed: 0,
        active: 0,
        weightKg: 0,
        lastAt: null,
        tripOrders: new Set(),
        completedOrders: new Set(),
        activeOrders: new Set(),
      }
      rows.set(key, row)
      return row
    }

    for (const d of saved) ensure({ id: d.id, name: d.name, plate: d.plate, phone: d.phone, vehicleType: d.vehicleType })

    const approvedOnOrder = new Map<string, number>()
    for (const a of assignments) {
      if (a.status === 'APPROVED') approvedOnOrder.set(a.orderId, (approvedOnOrder.get(a.orderId) ?? 0) + 1)
    }

    const dailyMap = new Map<string, { day: string; trips: number; approved: number; rejected: number; pending: number }>()
    const carriedOrders = new Set<string>()
    let approved = 0
    let rejected = 0
    let pending = 0

    for (const a of assignments) {
      const row = ensure({ id: a.driverId, name: a.name, plate: a.plate, phone: a.phone, vehicleType: a.vehicleType })
      if (a.status === 'APPROVED') {
        approved += 1
        row.approved += 1
        row.tripOrders.add(a.orderId)
        carriedOrders.add(a.orderId)
        if (a.order.status === 'COMPLETED') row.completedOrders.add(a.orderId)
        else if (a.order.status !== 'CANCELED') row.activeOrders.add(a.orderId)
        const weight = (a.order.actualWeightKg ?? a.order.approxWeightKg).toNumber()
        const share = approvedOnOrder.get(a.orderId) ?? 1
        row.weightKg += weight / share
      } else if (a.status === 'REJECTED') {
        rejected += 1
        row.rejected += 1
      } else {
        pending += 1
        row.pending += 1
      }
      if (!row.lastAt || a.createdAt > row.lastAt) row.lastAt = a.createdAt

      const day = tehranDay(a.createdAt)
      const bucket = dailyMap.get(day) ?? { day, trips: 0, approved: 0, rejected: 0, pending: 0 }
      bucket.trips += 1
      if (a.status === 'APPROVED') bucket.approved += 1
      else if (a.status === 'REJECTED') bucket.rejected += 1
      else bucket.pending += 1
      dailyMap.set(day, bucket)
    }

    const items = [...rows.values()]
      .map((r) => ({
        id: r.id,
        name: r.name,
        plate: r.plate,
        phone: r.phone,
        vehicleType: r.vehicleType,
        trips: r.tripOrders.size,
        approved: r.approved,
        rejected: r.rejected,
        pending: r.pending,
        completed: r.completedOrders.size,
        active: r.activeOrders.size,
        weightKg: r.weightKg,
        lastAt: r.lastAt,
      }))
      .sort((a, b) => b.trips - a.trips || a.name.localeCompare(b.name, 'fa'))

    const withTrips = items.filter((r) => r.trips > 0)
    const top = withTrips[0] ?? null
    const totalTrips = withTrips.reduce((s, r) => s + r.trips, 0)
    const carried = [...carriedOrders]
      .map((orderId) => assignments.find((a) => a.orderId === orderId)?.order)
      .filter((o): o is NonNullable<typeof o> => Boolean(o))
    const weightKg = carried.reduce((sum, order) => sum + (order.actualWeightKg ?? order.approxWeightKg).toNumber(), 0)
    const completedOrders = carried.filter((o) => o.status === 'COMPLETED').length
    const activeOrders = carried.filter((o) => o.status !== 'COMPLETED' && o.status !== 'CANCELED').length

    const vehicleMap = new Map<string, { type: string; trips: number; drivers: number }>()
    for (const r of items) {
      const type = r.vehicleType?.trim() || 'نامشخص'
      const bucket = vehicleMap.get(type) ?? { type, trips: 0, drivers: 0 }
      bucket.trips += r.trips
      bucket.drivers += 1
      vehicleMap.set(type, bucket)
    }

    return {
      from,
      to,
      totals: {
        drivers: saved.length,
        trips: totalTrips,
        approved,
        rejected,
        pending,
        completed: completedOrders,
        active: activeOrders,
        weightKg,
        avgTrips: withTrips.length ? totalTrips / withTrips.length : 0,
        topDriverName: top?.name ?? null,
        topDriverTrips: top?.trips ?? 0,
      },
      daily: [...dailyMap.values()].sort((a, b) => a.day.localeCompare(b.day)),
      ranking: withTrips.slice(0, 8).map((r) => ({ id: r.id, name: r.name, plate: r.plate, trips: r.trips, weightKg: r.weightKg })),
      byVehicleType: [...vehicleMap.values()].sort((a, b) => b.trips - a.trips || a.type.localeCompare(b.type, 'fa')),
      items,
    }
  }

  /**
   * Buyer order report: totals, daily trend, status / product split and the matching orders.
   * Optional `status`, `productId` and `groupId` narrow the set. Canceled orders stay in counts and the status chart,
   * but amounts and weights use only non-canceled orders (same rule as the staff sales report).
   */
  async orderReports(user: AuthUser, rawQuery: RawQuery) {
    const customer = await this.customerOf(user)
    const DAY = 24 * 60 * 60 * 1000
    const to = queryDate(rawQuery, 'to') ?? new Date()
    const from = queryDate(rawQuery, 'from') ?? new Date(to.getTime() - 30 * DAY)
    const status = queryString(rawQuery, 'status')
    const productId = queryString(rawQuery, 'productId')
    const groupId = queryString(rawQuery, 'groupId')
    const tehranDay = (d: Date) => d.toLocaleDateString('en-CA', { timeZone: 'Asia/Tehran' })

    const where: Prisma.OrderWhereInput = { customerId: customer.id, createdAt: { gte: from, lte: to } }
    if (status && Object.prototype.hasOwnProperty.call(ORDER_STATUS_TITLES, status)) {
      where.status = status as keyof typeof ORDER_STATUS_TITLES
    }
    if (productId) where.items = { some: { productId } }
    else if (groupId) where.items = { some: { product: { groupId } } }

    const orders = await this.prisma.order.findMany({
      where,
      include: {
        items: {
          orderBy: { id: 'asc' },
          include: { product: { select: { groupId: true, group: { select: { id: true, name: true } } } } },
        },
        payments: { select: { status: true, amount: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 500,
    })

    const itemMatches = (item: (typeof orders)[number]['items'][number]) => {
      if (productId) return item.productId === productId
      if (groupId) return item.product.groupId === groupId
      return true
    }
    const scoped = Boolean(productId || groupId)
    const amountOf = (o: (typeof orders)[number]) => {
      if (!scoped) return (o.finalPayable ?? o.payableAmount).toNumber()
      return o.items.filter(itemMatches).reduce((s, i) => s + (i.finalAmount ?? i.approxAmount).toNumber(), 0)
    }
    const weightOf = (o: (typeof orders)[number]) => {
      if (!scoped) return (o.actualWeightKg ?? o.approxWeightKg).toNumber()
      return o.items.filter(itemMatches).reduce((s, i) => s + (i.actualWeightKg ?? i.approxWeightKg).toNumber(), 0)
    }
    const paidOf = (o: (typeof orders)[number]) =>
      o.payments.filter((p) => p.status === 'APPROVED').reduce((s, p) => s + p.amount.toNumber(), 0)

    const valid = orders.filter((o) => o.status !== 'CANCELED')
    const completed = orders.filter((o) => o.status === 'COMPLETED')
    const canceled = orders.filter((o) => o.status === 'CANCELED')
    const open = orders.filter((o) => o.status !== 'COMPLETED' && o.status !== 'CANCELED')
    const amount = valid.reduce((s, o) => s + amountOf(o), 0)
    const weightKg = valid.reduce((s, o) => s + weightOf(o), 0)
    const paidAmount = valid.reduce((s, o) => s + paidOf(o), 0)
    const payable = valid.reduce((s, o) => s + (o.finalPayable ?? o.payableAmount).toNumber(), 0)

    const dailyMap = new Map<string, { day: string; orders: number; amount: number; weightKg: number; completed: number }>()
    for (const o of orders) {
      const day = tehranDay(o.createdAt)
      const bucket = dailyMap.get(day) ?? { day, orders: 0, amount: 0, weightKg: 0, completed: 0 }
      bucket.orders += 1
      if (o.status !== 'CANCELED') {
        bucket.amount += amountOf(o)
        bucket.weightKg += weightOf(o)
      }
      if (o.status === 'COMPLETED') bucket.completed += 1
      dailyMap.set(day, bucket)
    }

    const statusMap = new Map<string, { status: string; title: string; count: number; amount: number; weightKg: number }>()
    for (const key of Object.keys(ORDER_STATUS_TITLES) as (keyof typeof ORDER_STATUS_TITLES)[]) {
      statusMap.set(key, { status: key, title: ORDER_STATUS_TITLES[key], count: 0, amount: 0, weightKg: 0 })
    }
    for (const o of orders) {
      const row = statusMap.get(o.status)
      if (!row) continue
      row.count += 1
      if (o.status !== 'CANCELED') {
        row.amount += amountOf(o)
        row.weightKg += weightOf(o)
      }
    }

    const productMap = new Map<
      string,
      { productId: string; productName: string; groupId: string; groupName: string; orders: number; bundles: number; weightKg: number; amount: number }
    >()
    const groupMap = new Map<string, { groupId: string; groupName: string; orders: Set<string>; weightKg: number; amount: number }>()
    for (const o of valid) {
      const seenProducts = new Set<string>()
      for (const item of o.items) {
        if (!itemMatches(item)) continue
        const product = productMap.get(item.productId) ?? {
          productId: item.productId,
          productName: item.productName,
          groupId: item.product.groupId,
          groupName: item.product.group.name,
          orders: 0,
          bundles: 0,
          weightKg: 0,
          amount: 0,
        }
        if (!seenProducts.has(item.productId)) {
          product.orders += 1
          seenProducts.add(item.productId)
        }
        product.bundles += item.bundleCount
        product.weightKg += (item.actualWeightKg ?? item.approxWeightKg).toNumber()
        product.amount += (item.finalAmount ?? item.approxAmount).toNumber()
        productMap.set(item.productId, product)

        const group = groupMap.get(item.product.groupId) ?? {
          groupId: item.product.groupId,
          groupName: item.product.group.name,
          orders: new Set<string>(),
          weightKg: 0,
          amount: 0,
        }
        group.orders.add(o.id)
        group.weightKg += (item.actualWeightKg ?? item.approxWeightKg).toNumber()
        group.amount += (item.finalAmount ?? item.approxAmount).toNumber()
        groupMap.set(item.product.groupId, group)
      }
    }

    const byProduct = [...productMap.values()].sort((a, b) => b.amount - a.amount || a.productName.localeCompare(b.productName, 'fa'))
    const top = byProduct[0] ?? null

    return {
      from,
      to,
      totals: {
        orders: orders.length,
        completed: completed.length,
        open: open.length,
        canceled: canceled.length,
        amount,
        paidAmount,
        remaining: Math.max(0, payable - paidAmount),
        weightKg,
        avgAmount: valid.length ? amount / valid.length : 0,
        avgWeightKg: valid.length ? weightKg / valid.length : 0,
        topProductName: top?.productName ?? null,
        topProductAmount: top?.amount ?? 0,
      },
      daily: [...dailyMap.values()].sort((a, b) => a.day.localeCompare(b.day)),
      byStatus: [...statusMap.values()].filter((s) => s.count > 0),
      byProduct,
      byGroup: [...groupMap.values()]
        .map((g) => ({ groupId: g.groupId, groupName: g.groupName, orders: g.orders.size, weightKg: g.weightKg, amount: g.amount }))
        .sort((a, b) => b.amount - a.amount || a.groupName.localeCompare(b.groupName, 'fa')),
      items: orders.map((o) => ({
        id: o.id,
        number: o.number,
        status: o.status,
        statusTitle: ORDER_STATUS_TITLES[o.status],
        createdAt: o.createdAt,
        amount: amountOf(o),
        paidAmount: paidOf(o),
        weightKg: weightOf(o),
        itemsSummary: o.items.filter(itemMatches).map((i) => i.productName),
        remittanceNumber: o.remittanceNumber,
      })),
    }
  }

  /**
   * Buyer payment report: amounts by status / method, daily trend and the matching payments.
   * Optional `status` and `method` narrow the set.
   */
  async paymentReports(user: AuthUser, rawQuery: RawQuery) {
    const customer = await this.customerOf(user)
    const DAY = 24 * 60 * 60 * 1000
    const to = queryDate(rawQuery, 'to') ?? new Date()
    const from = queryDate(rawQuery, 'from') ?? new Date(to.getTime() - 30 * DAY)
    const status = queryString(rawQuery, 'status')
    const method = queryString(rawQuery, 'method')
    const tehranDay = (d: Date) => d.toLocaleDateString('en-CA', { timeZone: 'Asia/Tehran' })

    const where: Prisma.PaymentWhereInput = {
      order: { customerId: customer.id },
      createdAt: { gte: from, lte: to },
    }
    if (status && (PAYMENT_STATUSES as readonly string[]).includes(status)) {
      where.status = status as (typeof PAYMENT_STATUSES)[number]
    }
    if (method && (PAYMENT_METHODS as readonly string[]).includes(method)) {
      where.method = method as (typeof PAYMENT_METHODS)[number]
    }

    const payments = await this.prisma.payment.findMany({
      where,
      include: { order: { select: { id: true, number: true, remittanceNumber: true, payableAmount: true, finalPayable: true } } },
      orderBy: { createdAt: 'desc' },
      take: 500,
    })

    const METHOD_TITLES: Record<(typeof PAYMENT_METHODS)[number], string> = {
      RECEIPT: 'فیش بانکی / کارت‌به‌کارت',
      GATEWAY: 'درگاه پرداخت آنلاین',
      CREDIT: 'کسر از اعتبار حساب',
      CASH_CHEQUE: 'نقد / چک',
    }
    const STATUS_TITLES: Record<(typeof PAYMENT_STATUSES)[number], string> = {
      PENDING: 'در انتظار تایید',
      APPROVED: 'تایید شده',
      REJECTED: 'تایید نشد',
    }

    const sumOf = (rows: typeof payments) => rows.reduce((s, p) => s + p.amount.toNumber(), 0)
    const approved = payments.filter((p) => p.status === 'APPROVED')
    const pending = payments.filter((p) => p.status === 'PENDING')
    const rejected = payments.filter((p) => p.status === 'REJECTED')

    const dailyMap = new Map<string, { day: string; count: number; amount: number; approvedAmount: number }>()
    for (const p of payments) {
      const day = tehranDay(p.createdAt)
      const bucket = dailyMap.get(day) ?? { day, count: 0, amount: 0, approvedAmount: 0 }
      bucket.count += 1
      bucket.amount += p.amount.toNumber()
      if (p.status === 'APPROVED') bucket.approvedAmount += p.amount.toNumber()
      dailyMap.set(day, bucket)
    }

    const byStatus = PAYMENT_STATUSES.map((key) => {
      const rows = payments.filter((p) => p.status === key)
      return { status: key, title: STATUS_TITLES[key], count: rows.length, amount: sumOf(rows) }
    }).filter((s) => s.count > 0)

    const byMethod = PAYMENT_METHODS.map((key) => {
      const rows = payments.filter((p) => p.method === key)
      return { method: key, title: METHOD_TITLES[key], count: rows.length, amount: sumOf(rows) }
    }).filter((s) => s.count > 0)

    return {
      from,
      to,
      totals: {
        count: payments.length,
        amount: sumOf(payments),
        approvedCount: approved.length,
        approvedAmount: sumOf(approved),
        pendingCount: pending.length,
        pendingAmount: sumOf(pending),
        rejectedCount: rejected.length,
        rejectedAmount: sumOf(rejected),
        avgAmount: payments.length ? sumOf(payments) / payments.length : 0,
      },
      daily: [...dailyMap.values()].sort((a, b) => a.day.localeCompare(b.day)),
      byStatus,
      byMethod,
      items: payments.map((p) => ({
        id: p.id,
        orderId: p.orderId,
        orderNumber: p.order.number,
        remittanceNumber: p.order.remittanceNumber,
        orderPayable: (p.order.finalPayable ?? p.order.payableAmount).toNumber(),
        kind: p.kind,
        method: p.method,
        amount: p.amount.toNumber(),
        status: p.status,
        statusTitle: STATUS_TITLES[p.status],
        methodTitle: METHOD_TITLES[p.method],
        referenceNo: p.referenceNo,
        createdAt: p.createdAt,
        paidAt: p.paidAt,
      })),
    }
  }

  async listDrivers(user: AuthUser) {
    const customer = await this.customerOf(user)
    const drivers = await this.prisma.driver.findMany({
      where: { customerId: customer.id },
      orderBy: { createdAt: 'desc' },
    })
    const tripCounts = await this.tripCountsOf(drivers.map((d) => d.id))
    return drivers.map((d) => toDriverDto(d, tripCounts.get(d.id) ?? 0))
  }

  async getDriver(user: AuthUser, id: string) {
    const customer = await this.customerOf(user)
    const driver = await this.prisma.driver.findFirst({ where: { id, customerId: customer.id } })
    if (!driver) throw new ApiException(404, 'راننده یافت نشد')
    const tripCounts = await this.tripCountsOf([driver.id])
    return toDriverDto(driver, tripCounts.get(driver.id) ?? 0)
  }

  /** Distinct orders this saved driver was assigned to. */
  private async tripCountsOf(driverIds: string[]) {
    const counts = new Map<string, number>()
    if (driverIds.length === 0) return counts
    const rows = await this.prisma.orderDriver.findMany({
      where: { driverId: { in: driverIds } },
      select: { driverId: true, orderId: true },
    })
    const ordersOf = new Map<string, Set<string>>()
    for (const row of rows) {
      if (!row.driverId) continue
      const set = ordersOf.get(row.driverId) ?? new Set<string>()
      set.add(row.orderId)
      ordersOf.set(row.driverId, set)
    }
    for (const [id, orders] of ordersOf) counts.set(id, orders.size)
    return counts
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
    return toDriverDto(driver, 0)
  }

  async updateDriver(user: AuthUser, id: string, dto: DriverInputDto, audit: AuditFn) {
    const customer = await this.customerOf(user)
    const existing = await this.prisma.driver.findFirst({ where: { id, customerId: customer.id } })
    if (!existing) throw new ApiException(404, 'راننده یافت نشد')
    audit({ summary: `ویرایش راننده «${existing.name}»`, entityId: id })
    const updated = await this.prisma.driver.update({ where: { id }, data: this.normalizeDriver(dto) })
    const tripCounts = await this.tripCountsOf([id])
    return toDriverDto(updated, tripCounts.get(id) ?? 0)
  }

  async removeDriver(user: AuthUser, id: string, audit: AuditFn) {
    const customer = await this.customerOf(user)
    const existing = await this.prisma.driver.findFirst({ where: { id, customerId: customer.id } })
    if (!existing) throw new ApiException(404, 'راننده یافت نشد')
    audit({ summary: `حذف راننده «${existing.name}» از لیست رانندگان`, entityId: id })
    await this.prisma.driver.delete({ where: { id } })
  }
}
