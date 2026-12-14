import { Injectable } from '@nestjs/common'
import { queryDate, type RawQuery } from '../common/paging'
import { PrismaService } from '../prisma/prisma.service'

const DAY = 24 * 60 * 60 * 1000

@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService) {}

  /** Sales report for the period (default: last 30 days). Canceled orders are excluded from amounts. */
  async summary(query: RawQuery) {
    const to = queryDate(query, 'to') ?? new Date()
    const from = queryDate(query, 'from') ?? new Date(to.getTime() - 30 * DAY)

    const [daily, customers, statuses, ledger] = await Promise.all([
      this.prisma.$queryRaw<{ day: string; orders: number; amount: number; weight: number }[]>`
        SELECT to_char(("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Tehran', 'YYYY-MM-DD') AS day,
               count(*)::int AS orders,
               COALESCE(sum(COALESCE("finalPayable", "payableAmount")), 0)::float8 AS amount,
               COALESCE(sum(COALESCE("actualWeightKg", "approxWeightKg")), 0)::float8 AS weight
        FROM "Order"
        WHERE "status" <> 'CANCELED' AND ("createdAt" AT TIME ZONE 'UTC') >= ${from} AND ("createdAt" AT TIME ZONE 'UTC') <= ${to}
        GROUP BY 1 ORDER BY 1`,
      this.prisma.$queryRaw<{ id: string; name: string; orders: number; amount: number; weight: number }[]>`
        SELECT c."id", c."name", count(*)::int AS orders,
               COALESCE(sum(COALESCE(o."finalPayable", o."payableAmount")), 0)::float8 AS amount,
               COALESCE(sum(COALESCE(o."actualWeightKg", o."approxWeightKg")), 0)::float8 AS weight
        FROM "Order" o JOIN "Customer" c ON c."id" = o."customerId"
        WHERE o."status" <> 'CANCELED' AND (o."createdAt" AT TIME ZONE 'UTC') >= ${from} AND (o."createdAt" AT TIME ZONE 'UTC') <= ${to}
        GROUP BY c."id", c."name" ORDER BY amount DESC LIMIT 10`,
      this.prisma.order.groupBy({
        by: ['status'],
        where: { createdAt: { gte: from, lte: to } },
        _count: { _all: true },
      }),
      this.prisma.$queryRaw<{ credit: number; debt: number }[]>`
        SELECT COALESCE(sum(CASE WHEN net > 0 THEN net ELSE 0 END), 0)::float8 AS credit,
               COALESCE(sum(CASE WHEN net < 0 THEN -net ELSE 0 END), 0)::float8 AS debt
        FROM (
          SELECT sum(CASE WHEN "type" = 'CREDIT' THEN "amount" ELSE -"amount" END) AS net
          FROM "LedgerEntry" GROUP BY "customerId"
        ) t`,
    ])

    return {
      from,
      to,
      totals: {
        orders: daily.reduce((s, d) => s + d.orders, 0),
        amount: daily.reduce((s, d) => s + d.amount, 0),
        weightKg: daily.reduce((s, d) => s + d.weight, 0),
      },
      daily,
      topCustomers: customers,
      byStatus: statuses.map((s) => ({ status: s.status, count: s._count._all })),
      receivables: { customerCredit: ledger[0]?.credit ?? 0, customerDebt: ledger[0]?.debt ?? 0 },
    }
  }

  /** Counters of the work waiting for each unit. */
  async queues() {
    const [payments, drivers, loading, settlement, exit] = await Promise.all([
      this.prisma.payment.count({ where: { status: 'PENDING' } }),
      this.prisma.orderDriver.count({ where: { status: 'PENDING', order: { status: { not: 'CANCELED' } } } }),
      this.prisma.order.count({ where: { status: 'LOADING' } }),
      this.prisma.order.count({ where: { status: 'AWAITING_SETTLEMENT' } }),
      this.prisma.order.count({ where: { status: 'EXIT_ALLOWED' } }),
    ])
    return { pendingPayments: payments, pendingDrivers: drivers, loading, awaitingSettlement: settlement, exitAllowed: exit }
  }

  private range(query: RawQuery) {
    const to = queryDate(query, 'to') ?? new Date()
    const from = queryDate(query, 'from') ?? new Date(to.getTime() - 30 * DAY)
    return { from, to }
  }

  // ------------------------------------------------------------ Sales unit

  /** Per-customer sales in the period (canceled orders excluded) with the current account balance. */
  async customers(query: RawQuery) {
    const { from, to } = this.range(query)
    const rows = await this.prisma.$queryRaw<
      { id: string; name: string; orders: number; amount: number; weight: number; lastOrderAt: Date; balance: number }[]
    >`
      SELECT c."id", c."name", count(*)::int AS orders,
             COALESCE(sum(COALESCE(o."finalPayable", o."payableAmount")), 0)::float8 AS amount,
             COALESCE(sum(COALESCE(o."actualWeightKg", o."approxWeightKg")), 0)::float8 AS weight,
             max(o."createdAt") AS "lastOrderAt",
             COALESCE((SELECT sum(CASE WHEN l."type" = 'CREDIT' THEN l."amount" ELSE -l."amount" END)
                       FROM "LedgerEntry" l WHERE l."customerId" = c."id"), 0)::float8 AS balance
      FROM "Order" o JOIN "Customer" c ON c."id" = o."customerId"
      WHERE o."status" <> 'CANCELED' AND (o."createdAt" AT TIME ZONE 'UTC') >= ${from} AND (o."createdAt" AT TIME ZONE 'UTC') <= ${to}
      GROUP BY c."id", c."name" ORDER BY amount DESC LIMIT 500`
    return {
      from,
      to,
      totals: {
        customers: rows.length,
        orders: rows.reduce((s, r) => s + r.orders, 0),
        amount: rows.reduce((s, r) => s + r.amount, 0),
        weightKg: rows.reduce((s, r) => s + r.weight, 0),
      },
      items: rows,
    }
  }

  // ------------------------------------------------------------ Finance unit

  /** Payments registered in the period by method and status, plus the approved amount per day. */
  async payments(query: RawQuery) {
    const { from, to } = this.range(query)
    const [groups, daily] = await Promise.all([
      this.prisma.payment.groupBy({
        by: ['method', 'status'],
        where: { createdAt: { gte: from, lte: to } },
        _count: { _all: true },
        _sum: { amount: true },
      }),
      this.prisma.$queryRaw<{ day: string; count: number; amount: number }[]>`
        SELECT to_char(("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Tehran', 'YYYY-MM-DD') AS day,
               count(*)::int AS count, COALESCE(sum("amount"), 0)::float8 AS amount
        FROM "Payment"
        WHERE "status" = 'APPROVED' AND ("createdAt" AT TIME ZONE 'UTC') >= ${from} AND ("createdAt" AT TIME ZONE 'UTC') <= ${to}
        GROUP BY 1 ORDER BY 1`,
    ])
    const byMethod = groups.map((g) => ({
      method: g.method,
      status: g.status,
      count: g._count._all,
      amount: Number(g._sum.amount ?? 0),
    }))
    const sum = (status: string) => byMethod.filter((g) => g.status === status).reduce((s, g) => s + g.amount, 0)
    const count = (status: string) => byMethod.filter((g) => g.status === status).reduce((s, g) => s + g.count, 0)
    return {
      from,
      to,
      totals: {
        approvedAmount: sum('APPROVED'),
        approvedCount: count('APPROVED'),
        pendingAmount: sum('PENDING'),
        pendingCount: count('PENDING'),
        rejectedAmount: sum('REJECTED'),
        rejectedCount: count('REJECTED'),
      },
      byMethod,
      daily,
    }
  }

  /** Current account balance of every customer that owes or is owed money (not period based). */
  async receivables() {
    const rows = await this.prisma.$queryRaw<{ id: string; name: string; balance: number; lastEntryAt: Date }[]>`
      SELECT c."id", c."name",
             sum(CASE WHEN l."type" = 'CREDIT' THEN l."amount" ELSE -l."amount" END)::float8 AS balance,
             max(l."createdAt") AS "lastEntryAt"
      FROM "LedgerEntry" l JOIN "Customer" c ON c."id" = l."customerId"
      GROUP BY c."id", c."name"
      HAVING sum(CASE WHEN l."type" = 'CREDIT' THEN l."amount" ELSE -l."amount" END) <> 0
      ORDER BY balance ASC LIMIT 1000`
    const credit = rows.filter((r) => r.balance > 0)
    const debt = rows.filter((r) => r.balance < 0)
    return {
      totals: {
        customerCredit: credit.reduce((s, r) => s + r.balance, 0),
        customerDebt: debt.reduce((s, r) => s - r.balance, 0),
        creditors: credit.length,
        debtors: debt.length,
      },
      items: rows,
    }
  }

  // ------------------------------------------------------------ Drivers unit

  /** Drivers introduced in the period by review status, plus a daily trend. */
  async drivers(query: RawQuery) {
    const { from, to } = this.range(query)
    const [groups, daily] = await Promise.all([
      this.prisma.orderDriver.groupBy({
        by: ['status'],
        where: { createdAt: { gte: from, lte: to } },
        _count: { _all: true },
      }),
      this.prisma.$queryRaw<{ day: string; total: number; approved: number; rejected: number; pending: number }[]>`
        SELECT to_char(("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Tehran', 'YYYY-MM-DD') AS day,
               count(*)::int AS total,
               (count(*) FILTER (WHERE "status" = 'APPROVED'))::int AS approved,
               (count(*) FILTER (WHERE "status" = 'REJECTED'))::int AS rejected,
               (count(*) FILTER (WHERE "status" = 'PENDING'))::int AS pending
        FROM "OrderDriver"
        WHERE ("createdAt" AT TIME ZONE 'UTC') >= ${from} AND ("createdAt" AT TIME ZONE 'UTC') <= ${to}
        GROUP BY 1 ORDER BY 1`,
    ])
    const count = (status: string) => groups.find((g) => g.status === status)?._count._all ?? 0
    return {
      from,
      to,
      totals: { total: groups.reduce((s, g) => s + g._count._all, 0), approved: count('APPROVED'), rejected: count('REJECTED'), pending: count('PENDING') },
      daily,
    }
  }

  /** Trips per vehicle plate in the period. */
  async vehicles(query: RawQuery) {
    const { from, to } = this.range(query)
    const rows = await this.prisma.$queryRaw<
      { plate: string; name: string; phone: string; vehicleType: string | null; trips: number; approved: number; rejected: number; pending: number; lastAt: Date }[]
    >`
      SELECT upper(replace("plate", ' ', '')) AS plate, max("name") AS name, max("phone") AS phone, max("vehicleType") AS "vehicleType",
             count(*)::int AS trips,
             (count(*) FILTER (WHERE "status" = 'APPROVED'))::int AS approved,
             (count(*) FILTER (WHERE "status" = 'REJECTED'))::int AS rejected,
             (count(*) FILTER (WHERE "status" = 'PENDING'))::int AS pending,
             max("createdAt") AS "lastAt"
      FROM "OrderDriver"
      WHERE ("createdAt" AT TIME ZONE 'UTC') >= ${from} AND ("createdAt" AT TIME ZONE 'UTC') <= ${to}
      GROUP BY 1 ORDER BY trips DESC, 1 LIMIT 1000`
    return { from, to, totals: { vehicles: rows.length, trips: rows.reduce((s, r) => s + r.trips, 0) }, items: rows }
  }

  // ------------------------------------------------------------ Weighbridge unit

  /** Weighings recorded in the period, per day. */
  async weighingDaily(query: RawQuery) {
    const { from, to } = this.range(query)
    const daily = await this.prisma.$queryRaw<{ day: string; weighings: number; orders: number; weight: number }[]>`
      SELECT to_char(("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Tehran', 'YYYY-MM-DD') AS day,
             count(*)::int AS weighings, count(DISTINCT "orderId")::int AS orders,
             COALESCE(sum("weightKg"), 0)::float8 AS weight
      FROM "Weighing"
      WHERE ("createdAt" AT TIME ZONE 'UTC') >= ${from} AND ("createdAt" AT TIME ZONE 'UTC') <= ${to}
      GROUP BY 1 ORDER BY 1`
    const orders = await this.prisma.weighing.findMany({
      where: { createdAt: { gte: from, lte: to } },
      distinct: ['orderId'],
      select: { orderId: true },
    })
    return {
      from,
      to,
      totals: {
        weighings: daily.reduce((s, d) => s + d.weighings, 0),
        orders: orders.length,
        weightKg: daily.reduce((s, d) => s + d.weight, 0),
      },
      daily,
    }
  }

  /** Weighed weight and final amount per product in the period. */
  async weighingProducts(query: RawQuery) {
    const { from, to } = this.range(query)
    const rows = await this.prisma.$queryRaw<{ productName: string; weighings: number; weight: number; amount: number }[]>`
      SELECT oi."productName", count(*)::int AS weighings,
             COALESCE(sum(w."weightKg"), 0)::float8 AS weight,
             COALESCE(sum(oi."finalAmount"), 0)::float8 AS amount
      FROM "Weighing" w JOIN "OrderItem" oi ON oi."id" = w."orderItemId"
      WHERE (w."createdAt" AT TIME ZONE 'UTC') >= ${from} AND (w."createdAt" AT TIME ZONE 'UTC') <= ${to}
      GROUP BY oi."productName" ORDER BY weight DESC`
    return {
      from,
      to,
      totals: { products: rows.length, weighings: rows.reduce((s, r) => s + r.weighings, 0), weightKg: rows.reduce((s, r) => s + r.weight, 0) },
      items: rows,
    }
  }

  // ------------------------------------------------------------ Management

  /** One screen with the counters of every unit. */
  async overview(query: RawQuery) {
    const [queues, sales, payments, drivers, weighing, receivables] = await Promise.all([
      this.queues(),
      this.summary(query),
      this.payments(query),
      this.drivers(query),
      this.weighingDaily(query),
      this.receivables(),
    ])
    return {
      from: sales.from,
      to: sales.to,
      queues,
      sales: { orders: sales.totals.orders, amount: sales.totals.amount, weightKg: sales.totals.weightKg },
      finance: { ...payments.totals, customerCredit: receivables.totals.customerCredit, customerDebt: receivables.totals.customerDebt },
      drivers: drivers.totals,
      weighbridge: weighing.totals,
    }
  }

  /** Orders that are not completed or canceled yet, with how long they have been waiting in the current status. */
  async openOrders() {
    const rows = await this.prisma.$queryRaw<
      { id: string; number: number; customer: string; status: string; amount: number; createdAt: Date; updatedAt: Date; ageHours: number }[]
    >`
      SELECT o."id", o."number", c."name" AS customer, o."status"::text AS status,
             COALESCE(o."finalPayable", o."payableAmount")::float8 AS amount,
             o."createdAt", o."updatedAt",
             (extract(epoch FROM (now() - o."updatedAt")) / 3600)::float8 AS "ageHours"
      FROM "Order" o JOIN "Customer" c ON c."id" = o."customerId"
      WHERE o."status" NOT IN ('COMPLETED', 'CANCELED')
      ORDER BY o."updatedAt" ASC LIMIT 1000`
    const map = new Map<string, { status: string; count: number; amount: number; oldestHours: number }>()
    for (const r of rows) {
      const g = map.get(r.status) ?? { status: r.status, count: 0, amount: 0, oldestHours: 0 }
      g.count += 1
      g.amount += r.amount
      g.oldestHours = Math.max(g.oldestHours, r.ageHours)
      map.set(r.status, g)
    }
    return { totals: { orders: rows.length, amount: rows.reduce((s, r) => s + r.amount, 0) }, byStatus: [...map.values()], items: rows }
  }
}
