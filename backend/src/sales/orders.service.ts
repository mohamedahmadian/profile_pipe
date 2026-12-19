import { Injectable } from '@nestjs/common'
import type { OrderStatus, Prisma } from '@prisma/client'
import { ApiException } from '../common/api-exception'
import { fileUrl } from '../common/constants'
import {
  parsePageQuery,
  queryAmount,
  queryDate,
  queryString,
  resolveOrderBy,
  toPaged,
  type RawQuery,
} from '../common/paging'
import type { AuditFn } from '../common/types'
import { PricesService } from '../catalog/prices.service'
import { frontendOrigin, GATEWAY_MERCHANT_ID } from '../gateway/gateway.constants'
import { GatewayService } from '../gateway/gateway.service'
import { PrismaService } from '../prisma/prisma.service'
import { normalizePhone } from '../sms/phone'
import {
  AddOrderDriverDto,
  DriverInputDto,
  CreateOrderDto,
  CreatePaymentDto,
  GatewayCallbackDto,
  GatewayPaymentDto,
  OrderNotesDto,
  RecordWeighingDto,
  UpdateOrderItemsDto,
} from './dto/order.dto'
import { OrderNotifierService, type NotifyVars } from './order-notifier.service'
import {
  orderDetailInclude,
  orderListInclude,
  sumApproved,
  toOrderDetailDto,
  toOrderListDto,
} from './order.mapper'
import { SalesSettingsService } from './sales-settings.service'
import { ORDER_STATUS_TITLES, type SmsEvent } from './sales.constants'

export interface Actor {
  id: string
  name: string
  /** Buyer-panel user: only sees and changes own orders. */
  isBuyer: boolean
}

interface Notice {
  event: SmsEvent
  vars?: NotifyVars
}

/** What the buyer sees on the page they return to from the payment gateway. */
export interface GatewayPaymentResult {
  success: boolean
  message: string
  orderId: string
  orderNumber: number
  authority: string
  amount: number
  /** Reference number (RRN) and trace number issued by the bank. */
  refId: string | null
  traceNo: string | null
  cardPan: string | null
  bankName: string | null
  paidAt: Date | null
}

const ALL_STATUSES = Object.keys(ORDER_STATUS_TITLES) as OrderStatus[]
const PRE_REMITTANCE: OrderStatus[] = ['AWAITING_PAYMENT', 'PAYMENT_REVIEW']
const METHOD_TITLES: Record<string, string> = {
  RECEIPT: 'فیش بانکی / کارت‌به‌کارت',
  GATEWAY: 'درگاه پرداخت آنلاین',
  CREDIT: 'کسر از اعتبار حساب',
  CASH_CHEQUE: 'نقد / چک',
}

const rial = (n: number) => `${n.toLocaleString('fa-IR')} ریال`
const kg = (n: number) => `${n.toLocaleString('fa-IR', { maximumFractionDigits: 3 })} کیلوگرم`
const round3 = (n: number) => Math.round(n * 1000) / 1000
const money = (weightKg: number, pricePerKg: number) => Math.round(weightKg * pricePerKg)
const vatOf = (subtotal: number, percent: number) => Math.round((subtotal * percent) / 100)

function computeExpiry(now: Date, time: string) {
  const [h, m] = time.split(':').map(Number)
  const date = new Date(now)
  date.setHours(h || 0, m || 0, 0, 0)
  if (date <= now) date.setDate(date.getDate() + 1)
  return date
}

@Injectable()
export class OrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly prices: PricesService,
    private readonly settings: SalesSettingsService,
    private readonly notifier: OrderNotifierService,
    private readonly gateway: GatewayService,
  ) {}

  // ------------------------------------------------------------ helpers

  private async addEvent(
    tx: Prisma.TransactionClient,
    orderId: string,
    title: string,
    actor: Actor | null,
    options: { status?: OrderStatus; note?: string | null } = {},
  ) {
    await tx.orderEvent.create({
      data: {
        orderId,
        title,
        status: options.status ?? null,
        note: options.note ?? null,
        actorId: actor?.id ?? null,
        actorName: actor?.name ?? 'سیستم',
      },
    })
  }

  private async flush(orderId: string, notices: Notice[]) {
    for (const n of notices) await this.notifier.notify(orderId, n.event, n.vars)
  }

  async customerBalance(db: Prisma.TransactionClient | PrismaService, customerId: string) {
    const rows = await db.ledgerEntry.groupBy({ by: ['type'], where: { customerId }, _sum: { amount: true } })
    const sum = (type: string) => rows.find((r) => r.type === type)?._sum.amount?.toNumber() ?? 0
    return sum('CREDIT') - sum('DEBIT')
  }

  private async findOrder(id: string, scopeCustomerId?: string) {
    const order = await this.prisma.order.findFirst({
      where: { id, ...(scopeCustomerId ? { customerId: scopeCustomerId } : {}) },
      include: { items: { include: { weighing: true } }, payments: true, drivers: true },
    })
    if (!order) throw new ApiException(404, 'سفارش یافت نشد')
    return order
  }

  private requireStatus(status: OrderStatus, allowed: OrderStatus[], message: string) {
    if (!allowed.includes(status)) throw new ApiException(409, message)
  }

  // ------------------------------------------------------------ reads

  async list(rawQuery: RawQuery, scopeCustomerId?: string) {
    const query = parsePageQuery(rawQuery)
    const and: Prisma.OrderWhereInput[] = []
    if (scopeCustomerId) and.push({ customerId: scopeCustomerId })

    const customerId = queryString(rawQuery, 'customerId')
    if (customerId && !scopeCustomerId) and.push({ customerId })

    const driverId = queryString(rawQuery, 'driverId')
    if (driverId) and.push({ drivers: { some: { driverId } } })

    const statuses = (queryString(rawQuery, 'status') ?? '')
      .split(',')
      .filter((s): s is OrderStatus => (ALL_STATUSES as string[]).includes(s))
    if (statuses.length) and.push({ status: { in: statuses } })
    if (queryString(rawQuery, 'group') === 'active') and.push({ status: { notIn: ['COMPLETED', 'CANCELED'] } })

    const from = queryDate(rawQuery, 'from')
    const to = queryDate(rawQuery, 'to')
    if (from) and.push({ createdAt: { gte: from } })
    if (to) and.push({ createdAt: { lte: to } })

    // Amount range on the effective payable amount (final amount once settled, otherwise the invoice amount).
    const minAmount = queryAmount(rawQuery, 'minAmount')
    const maxAmount = queryAmount(rawQuery, 'maxAmount')
    if (minAmount !== null || maxAmount !== null) {
      const range = { ...(minAmount !== null ? { gte: minAmount } : {}), ...(maxAmount !== null ? { lte: maxAmount } : {}) }
      and.push({ OR: [{ finalPayable: range }, { finalPayable: null, payableAmount: range }] })
    }

    if (query.search) {
      const digits = query.search.replace(/[^\d]/g, '')
      const or: Prisma.OrderWhereInput[] = [
        { customer: { name: { contains: query.search, mode: 'insensitive' } } },
        { customer: { phone: { contains: query.search } } },
        { drivers: { some: { plate: { contains: query.search, mode: 'insensitive' } } } },
      ]
      if (digits) {
        or.push({ remittanceNumber: { contains: digits } })
        if (digits.length <= 9) or.push({ number: Number(digits) })
      }
      and.push({ OR: or })
    }

    const where: Prisma.OrderWhereInput = and.length ? { AND: and } : {}
    const orderBy = resolveOrderBy<Prisma.OrderOrderByWithRelationInput>(
      query,
      {
        number: (dir) => ({ number: dir }),
        createdAt: (dir) => ({ createdAt: dir }),
        status: (dir) => ({ status: dir }),
        payableAmount: (dir) => ({ payableAmount: dir }),
        customerName: (dir) => ({ customer: { name: dir } }),
      },
      { createdAt: 'desc' },
      { id: 'asc' },
    )
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.order.count({ where }),
      this.prisma.order.findMany({ where, orderBy, skip: query.skip, take: query.pageSize, include: orderListInclude }),
    ])
    const paid = await this.prisma.payment.groupBy({
      by: ['orderId'],
      where: { orderId: { in: rows.map((r) => r.id) }, status: 'APPROVED' },
      _sum: { amount: true },
    })
    const paidMap = new Map(paid.map((p) => [p.orderId, p._sum.amount?.toNumber() ?? 0]))
    return toPaged(
      rows.map((r) => toOrderListDto(r, paidMap.get(r.id) ?? 0)),
      total,
      query,
    )
  }

  async detail(id: string, actor: Actor, scopeCustomerId?: string) {
    const order = await this.prisma.order.findFirst({
      where: { id, ...(scopeCustomerId ? { customerId: scopeCustomerId } : {}) },
      include: orderDetailInclude,
    })
    if (!order) throw new ApiException(404, 'سفارش یافت نشد')
    const balance = await this.customerBalance(this.prisma, order.customerId)
    return toOrderDetailDto(order, { isBuyer: actor.isBuyer }, balance)
  }

  // ------------------------------------------------------------ create

  async create(dto: CreateOrderDto, actor: Actor, scopeCustomerId: string | undefined, audit: AuditFn) {
    const customerId = scopeCustomerId ?? dto.customerId
    if (!customerId) throw ApiException.validation({ customerId: 'مشتری را انتخاب کنید' })
    const customer = await this.prisma.customer.findUnique({ where: { id: customerId } })
    if (!customer) throw ApiException.validation({ customerId: 'مشتری انتخاب‌شده وجود ندارد' })
    if (!customer.isActive) throw ApiException.validation({ customerId: 'این مشتری غیرفعال است' })

    const { info, now, lines, subtotal, vatAmount, approxWeightKg, payableAmount } = await this.buildLines(dto.items)

    const order = await this.prisma.$transaction(async (tx) => {
      const created = await tx.order.create({
        data: {
          customerId,
          createdById: actor.id,
          buyerNote: dto.buyerNote ?? null,
          priceExpiresAt: computeExpiry(now, info.priceExpiryTime),
          vatPercent: info.vatPercent,
          approxWeightKg,
          subtotal,
          vatAmount,
          payableAmount,
          items: { create: lines },
        },
      })
      await this.addEvent(tx, created.id, 'سفارش و پیش‌فاکتور ثبت شد', actor, { status: 'AWAITING_PAYMENT' })
      return created
    })
    audit({ summary: `ثبت سفارش شماره ${order.number} برای «${customer.name}» (${rial(payableAmount)})`, entityId: order.id })
    await this.flush(order.id, [{ event: 'ORDER_CREATED', vars: { amount: payableAmount } }])
    return this.detail(order.id, actor, scopeCustomerId)
  }

  /** Prices the requested products at today's prices and computes the pre-invoice totals. */
  private async buildLines(items: CreateOrderDto['items']) {
    // Merge duplicated products.
    const counts = new Map<string, number>()
    for (const item of items) counts.set(item.productId, (counts.get(item.productId) ?? 0) + item.bundleCount)

    const products = await this.prisma.product.findMany({ where: { id: { in: [...counts.keys()] } } })
    if (products.length !== counts.size) throw ApiException.validation({ items: 'یکی از کالاها وجود ندارد' })
    const priceMap = await this.prices.resolve(products)

    const info = await this.settings.getInfo()
    const now = new Date()
    const lines = products.map((product) => {
      const price = priceMap.get(product.id)
      if (!product.isActive) throw ApiException.validation({ items: `کالای «${product.name}» غیرفعال است` })
      if (!price) throw ApiException.validation({ items: `برای کالای «${product.name}» قیمتی ثبت نشده است` })
      if (!product.bundleWeightKg) {
        throw ApiException.validation({ items: `وزن هر بسته کالای «${product.name}» مشخص نشده است` })
      }
      const bundleWeightKg = product.bundleWeightKg.toNumber()
      const bundleCount = counts.get(product.id)!
      const approxWeightKg = round3(bundleWeightKg * bundleCount)
      return {
        productId: product.id,
        productName: product.name,
        bundleCount,
        pricePerKg: price.pricePerKg,
        bundleWeightKg,
        approxWeightKg,
        approxAmount: money(approxWeightKg, price.pricePerKg),
        // Until the item is weighed, its exact weight equals the approximate one.
        actualWeightKg: approxWeightKg,
        finalAmount: money(approxWeightKg, price.pricePerKg),
      }
    })

    const subtotal = lines.reduce((s, l) => s + l.approxAmount, 0)
    const vatAmount = vatOf(subtotal, info.vatPercent)
    const approxWeightKg = round3(lines.reduce((s, l) => s + l.approxWeightKg, 0))
    return { info, now, lines, subtotal, vatAmount, approxWeightKg, payableAmount: subtotal + vatAmount }
  }

  /** The buyer changes the items of his own order, as long as no payment has been registered yet. */
  async updateOrder(id: string, dto: CreateOrderDto, actor: Actor, scopeCustomerId: string, audit: AuditFn) {
    const order = await this.findOrder(id, scopeCustomerId)
    this.requireStatus(order.status, ['AWAITING_PAYMENT'], 'در این مرحله امکان ویرایش سفارش وجود ندارد')
    if (order.payments.some((p) => p.status !== 'REJECTED')) {
      throw new ApiException(409, 'پس از ثبت پرداخت امکان ویرایش سفارش وجود ندارد')
    }

    const { info, now, lines, subtotal, vatAmount, approxWeightKg, payableAmount } = await this.buildLines(dto.items)
    await this.prisma.$transaction(async (tx) => {
      await tx.orderItem.deleteMany({ where: { orderId: id } })
      await tx.order.update({
        where: { id },
        data: {
          buyerNote: dto.buyerNote ?? null,
          priceExpiresAt: computeExpiry(now, info.priceExpiryTime),
          vatPercent: info.vatPercent,
          approxWeightKg,
          subtotal,
          vatAmount,
          payableAmount,
          items: { create: lines },
        },
      })
      await this.addEvent(tx, id, 'سفارش توسط خریدار ویرایش شد', actor, {
        note: `مبلغ جدید پیش‌فاکتور: ${rial(payableAmount)}`,
      })
    })
    audit({ summary: `ویرایش سفارش شماره ${order.number} (${rial(payableAmount)})`, entityId: id })
    return this.detail(id, actor, scopeCustomerId)
  }

  // ------------------------------------------------------------ before remittance

  /** Management / finance may correct the approximate weight of a line before the payment is approved. */
  async updateItems(id: string, dto: UpdateOrderItemsDto, actor: Actor, audit: AuditFn) {
    const order = await this.findOrder(id)
    this.requireStatus(order.status, PRE_REMITTANCE, 'پس از صدور حواله، وزن تقریبی قابل اصلاح نیست')

    const notices: Notice[] = []
    await this.prisma.$transaction(async (tx) => {
      const byId = new Map(order.items.map((i) => [i.id, i]))
      for (const change of dto.items) {
        const item = byId.get(change.itemId)
        if (!item) throw ApiException.validation({ items: 'ردیف سفارش معتبر نیست' })
        const approxWeightKg = round3(change.approxWeightKg)
        await tx.orderItem.update({
          where: { id: item.id },
          data: {
            approxWeightKg,
            approxAmount: money(approxWeightKg, item.pricePerKg),
            // Not weighed yet: the exact weight follows the approximate one.
            ...(item.weighing ? {} : { actualWeightKg: approxWeightKg, finalAmount: money(approxWeightKg, item.pricePerKg) }),
          },
        })
      }
      const items = await tx.orderItem.findMany({ where: { orderId: id } })
      const subtotal = items.reduce((s, i) => s + i.approxAmount.toNumber(), 0)
      const vatAmount = vatOf(subtotal, order.vatPercent.toNumber())
      await tx.order.update({
        where: { id },
        data: {
          approxWeightKg: round3(items.reduce((s, i) => s + i.approxWeightKg.toNumber(), 0)),
          subtotal,
          vatAmount,
          payableAmount: subtotal + vatAmount,
        },
      })
      await this.addEvent(tx, id, 'وزن تقریبی کالاها اصلاح شد', actor, {
        note: `مبلغ جدید پیش‌فاکتور: ${rial(subtotal + vatAmount)}`,
      })
      notices.push({ event: 'ITEMS_UPDATED', vars: { amount: subtotal + vatAmount } })
      await this.afterPaymentChange(tx, id, actor, notices, { quiet: true })
    })
    audit({ summary: `اصلاح وزن تقریبی سفارش شماره ${order.number}`, entityId: id })
    await this.flush(id, notices)
    return this.detail(id, actor)
  }

  async updateNotes(id: string, dto: OrderNotesDto, actor: Actor, audit: AuditFn) {
    const order = await this.findOrder(id)
    await this.prisma.order.update({
      where: { id },
      data: { financeNote: dto.financeNote ?? null, loadingFeeNote: dto.loadingFeeNote ?? null },
    })
    audit({ summary: `ثبت یادداشت مالی سفارش شماره ${order.number}`, entityId: id })
    return this.detail(id, actor)
  }

  async cancel(id: string, reason: string | null, actor: Actor, scopeCustomerId: string | undefined, audit: AuditFn) {
    const order = await this.findOrder(id, scopeCustomerId)
    const cancellable: OrderStatus[] = actor.isBuyer
      ? ['AWAITING_PAYMENT']
      : ['AWAITING_PAYMENT', 'PAYMENT_REVIEW', 'REMITTANCE_ISSUED']
    this.requireStatus(order.status, cancellable, 'در این مرحله امکان لغو سفارش وجود ندارد')
    if (actor.isBuyer && order.payments.some((p) => p.status !== 'REJECTED')) {
      throw new ApiException(409, 'برای سفارشی که پرداخت ثبت شده، لغو را با واحد مالی هماهنگ کنید')
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.payment.updateMany({
        where: { orderId: id, status: 'PENDING' },
        data: { status: 'REJECTED', reviewNote: 'سفارش لغو شد', reviewedAt: new Date() },
      })
      const refund = sumApproved(order.payments)
      await tx.ledgerEntry.deleteMany({ where: { orderId: id, reason: 'ORDER_BALANCE' } })
      if (refund > 0) {
        await tx.ledgerEntry.create({
          data: {
            customerId: order.customerId,
            orderId: id,
            type: 'CREDIT',
            reason: 'ORDER_BALANCE',
            amount: refund,
            description: `بازگشت وجه سفارش لغوشده شماره ${order.number}`,
          },
        })
      }
      await tx.order.update({
        where: { id },
        data: { status: 'CANCELED', canceledAt: new Date(), cancelReason: reason },
      })
      await this.addEvent(tx, id, 'سفارش لغو شد', actor, { status: 'CANCELED', note: reason })
    })
    audit({ summary: `لغو سفارش شماره ${order.number}`, entityId: id })
    await this.flush(id, [{ event: 'CANCELED' }])
    return this.detail(id, actor, scopeCustomerId)
  }

  // ------------------------------------------------------------ payments

  async addPayment(
    id: string,
    dto: CreatePaymentDto,
    actor: Actor,
    scopeCustomerId: string | undefined,
    canApprove: boolean,
    audit: AuditFn,
  ) {
    const order = await this.findOrder(id, scopeCustomerId)
    const kind = this.paymentKind(order.status)
    if (!kind) throw new ApiException(409, 'در این مرحله امکان ثبت پرداخت وجود ندارد')

    const paidAt = await this.validatePaymentInput(dto, actor)

    const notices: Notice[] = []
    await this.prisma.$transaction(async (tx) => {
      const isCredit = dto.method === 'CREDIT'
      if (isCredit) {
        const balance = await this.customerBalance(tx, order.customerId)
        if (dto.amount > balance) {
          throw ApiException.validation({ amount: `اعتبار حساب برای این مبلغ کافی نیست (اعتبار: ${rial(Math.max(balance, 0))})` })
        }
      }
      const approved = isCredit || (canApprove && dto.approve === true)
      const payment = await tx.payment.create({
        data: {
          orderId: id,
          kind,
          method: dto.method,
          amount: dto.amount,
          status: approved ? 'APPROVED' : 'PENDING',
          referenceNo: dto.referenceNo ?? null,
          receiptFileId: dto.receiptFileId ?? null,
          paidAt,
          description: dto.description ?? null,
          createdById: actor.id,
          reviewedById: approved && !isCredit ? actor.id : null,
          reviewedAt: approved ? new Date() : null,
        },
      })
      if (isCredit) {
        await tx.ledgerEntry.create({
          data: {
            customerId: order.customerId,
            orderId: id,
            paymentId: payment.id,
            type: 'DEBIT',
            reason: 'CREDIT_USED',
            amount: dto.amount,
            description: `استفاده از اعتبار حساب برای سفارش شماره ${order.number}`,
          },
        })
      }
      await this.addEvent(tx, id, `پرداخت ${rial(dto.amount)} (${METHOD_TITLES[dto.method]}) ثبت شد`, actor, {
        note: approved ? 'تایید شده' : 'در انتظار تایید واحد مالی',
      })
      if (!approved) notices.push({ event: 'PAYMENT_RECEIVED', vars: { amount: dto.amount } })
      await this.afterPaymentChange(tx, id, actor, notices, { approvedAmount: approved ? dto.amount : undefined })
    })
    audit({ summary: `ثبت پرداخت ${rial(dto.amount)} برای سفارش شماره ${order.number}`, entityId: id })
    await this.flush(id, notices)
    return this.detail(id, actor, scopeCustomerId)
  }

  /** Shared checks of a manually registered payment; returns the parsed payment date. */
  private async validatePaymentInput(dto: CreatePaymentDto, actor: Actor) {
    if (dto.method === 'GATEWAY') {
      throw ApiException.validation({ method: 'پرداخت آنلاین از طریق اتصال به درگاه انجام می‌شود، نه ثبت دستی' })
    }
    if (dto.method === 'RECEIPT' && !dto.receiptFileId && !dto.referenceNo) {
      throw ApiException.validation({ receiptFileId: 'تصویر فیش یا شماره پیگیری را وارد کنید' })
    }
    if (dto.receiptFileId) {
      const file = await this.prisma.fileRecord.findUnique({ where: { id: dto.receiptFileId } })
      if (!file) throw ApiException.validation({ receiptFileId: 'فایل بارگذاری‌شده یافت نشد' })
    }
    let paidAt: Date | null = null
    if (dto.paidAt) {
      paidAt = new Date(dto.paidAt)
      if (Number.isNaN(paidAt.getTime())) throw ApiException.validation({ paidAt: 'تاریخ پرداخت معتبر نیست' })
    }
    if (dto.method === 'CASH_CHEQUE' && actor.isBuyer) {
      throw ApiException.validation({ method: 'ثبت پرداخت نقد یا چک توسط واحد مالی انجام می‌شود' })
    }
    return paidAt
  }

  /** A payment can be changed or removed only while it is waiting for finance; online and credit payments never are. */
  private async findEditablePayment(id: string, paymentId: string, scopeCustomerId: string | undefined) {
    const order = await this.findOrder(id, scopeCustomerId)
    const payment = order.payments.find((p) => p.id === paymentId)
    if (!payment) throw new ApiException(404, 'پرداخت یافت نشد')
    if (payment.status !== 'PENDING') {
      throw new ApiException(409, 'فقط پرداخت‌های در انتظار تایید قابل ویرایش یا حذف هستند')
    }
    if (payment.method === 'GATEWAY' || payment.method === 'CREDIT') {
      throw new ApiException(409, 'پرداخت آنلاین یا از اعتبار حساب قابل ویرایش یا حذف نیست')
    }
    return { order, payment }
  }

  async updatePayment(
    id: string,
    paymentId: string,
    dto: CreatePaymentDto,
    actor: Actor,
    scopeCustomerId: string | undefined,
    audit: AuditFn,
  ) {
    const { order, payment } = await this.findEditablePayment(id, paymentId, scopeCustomerId)
    if (dto.method === 'CREDIT') {
      throw ApiException.validation({ method: 'روش پرداخت از اعتبار حساب در ویرایش قابل انتخاب نیست' })
    }
    const paidAt = await this.validatePaymentInput(dto, actor)

    const notices: Notice[] = []
    await this.prisma.$transaction(async (tx) => {
      await tx.payment.update({
        where: { id: paymentId },
        data: {
          method: dto.method,
          amount: dto.amount,
          referenceNo: dto.referenceNo ?? null,
          receiptFileId: dto.method === 'RECEIPT' ? (dto.receiptFileId ?? null) : null,
          paidAt,
          description: dto.description ?? null,
        },
      })
      await this.addEvent(tx, id, `پرداخت ${rial(payment.amount.toNumber())} ویرایش شد`, actor, {
        note: `مبلغ جدید: ${rial(dto.amount)} (${METHOD_TITLES[dto.method]})`,
      })
      await this.afterPaymentChange(tx, id, actor, notices, { quiet: true })
    })
    audit({ summary: `ویرایش پرداخت ${rial(dto.amount)} سفارش شماره ${order.number}`, entityId: id })
    return this.detail(id, actor, scopeCustomerId)
  }

  async removePayment(id: string, paymentId: string, actor: Actor, scopeCustomerId: string | undefined, audit: AuditFn) {
    const { order, payment } = await this.findEditablePayment(id, paymentId, scopeCustomerId)
    const notices: Notice[] = []
    await this.prisma.$transaction(async (tx) => {
      await tx.payment.delete({ where: { id: paymentId } })
      await this.addEvent(tx, id, `پرداخت ${rial(payment.amount.toNumber())} حذف شد`, actor)
      await this.afterPaymentChange(tx, id, actor, notices)
    })
    audit({ summary: `حذف پرداخت ${rial(payment.amount.toNumber())} سفارش شماره ${order.number}`, entityId: id })
    return this.detail(id, actor, scopeCustomerId)
  }

  private paymentKind(status: OrderStatus) {
    if (PRE_REMITTANCE.includes(status)) return 'PREPAY' as const
    return status === 'AWAITING_SETTLEMENT' ? ('EXTRA' as const) : null
  }

  // ------------------------------------------------------------ online (gateway) payments

  /** Step 1: opens a gateway session for the amount the buyer wants to pay now; the client redirects to `paymentUrl`. */
  async startGatewayPayment(id: string, dto: GatewayPaymentDto, scopeCustomerId: string, audit: AuditFn) {
    const order = await this.findOrder(id, scopeCustomerId)
    if (!this.paymentKind(order.status)) throw new ApiException(409, 'در این مرحله امکان پرداخت وجود ندارد')

    const target = order.finalPayable?.toNumber() ?? order.payableAmount.toNumber()
    const remaining = target - sumApproved(order.payments)
    if (remaining <= 0) throw new ApiException(409, 'مبلغ این سفارش به‌طور کامل پرداخت شده است')
    if (dto.amount > remaining) {
      throw ApiException.validation({ amount: `مبلغ از مانده سفارش بیشتر است (مانده: ${rial(remaining)})` })
    }

    const customer = await this.prisma.customer.findUniqueOrThrow({ where: { id: order.customerId } })
    const session = await this.gateway.request({
      merchantId: GATEWAY_MERCHANT_ID,
      amount: dto.amount,
      description: `پرداخت سفارش شماره ${order.number.toLocaleString('fa-IR')}`,
      callbackUrl: `${frontendOrigin()}/payment/callback`,
      mobile: customer.phone,
      merchantRef: order.id,
    })
    audit({ summary: `ورود به درگاه پرداخت آنلاین برای سفارش شماره ${order.number} (${rial(dto.amount)})`, entityId: id })
    return { authority: session.authority, paymentUrl: session.paymentUrl, amount: dto.amount }
  }

  /**
   * Step 2: the buyer is back from the gateway (`Authority` + `Status`). On `OK` the payment is verified with the
   * gateway and recorded as an approved payment; calling it again with the same authority is safe.
   */
  async completeGatewayPayment(
    dto: GatewayCallbackDto,
    actor: Actor,
    scopeCustomerId: string,
    audit: AuditFn,
  ): Promise<GatewayPaymentResult> {
    const session = await this.gateway.findByAuthority(dto.authority)
    if (!session?.merchantRef) throw new ApiException(404, 'پرداخت یافت نشد')
    const order = await this.findOrder(session.merchantRef, scopeCustomerId)
    const amount = session.amount.toNumber()

    const result = (success: boolean, message: string, extra: Partial<GatewayPaymentResult> = {}): GatewayPaymentResult => ({
      success,
      message,
      orderId: order.id,
      orderNumber: order.number,
      amount,
      authority: session.authority,
      refId: null,
      traceNo: null,
      cardPan: null,
      bankName: null,
      paidAt: null,
      ...extra,
    })

    const recorded = await this.prisma.payment.findUnique({ where: { gatewayAuthority: session.authority } })
    if (recorded) return result(true, 'پرداخت شما قبلاً ثبت شده است', this.paidExtra(session, recorded.paidAt))

    const fail = async (message: string, title: string) => {
      if (await this.gateway.markHandled(session.id)) {
        await this.prisma.$transaction((tx) => this.addEvent(tx, order.id, title, actor, { note: message }))
        audit({ summary: `${title} - سفارش شماره ${order.number}`, entityId: order.id })
      }
      return result(false, message)
    }

    if (dto.status !== 'OK') {
      const canceled = session.status === 'CANCELED'
      return fail(session.failReason ?? 'پرداخت انجام نشد', canceled ? 'پرداخت آنلاین توسط خریدار لغو شد' : 'پرداخت آنلاین ناموفق بود')
    }

    const verified = await this.gateway.verify({ merchantId: session.merchantId, authority: session.authority, amount })
    if (verified.code !== 100 && verified.code !== 101) return fail(verified.message, 'پرداخت آنلاین ناموفق بود')

    const notices: Notice[] = []
    try {
      await this.prisma.$transaction(async (tx) => {
        const fresh = await tx.order.findUniqueOrThrow({ where: { id: order.id } })
        const kind = this.paymentKind(fresh.status)
        const paidAt = verified.paidAt ?? new Date()
        await tx.payment.create({
          data: {
            orderId: order.id,
            kind: kind ?? 'EXTRA',
            method: 'GATEWAY',
            amount,
            status: 'APPROVED',
            referenceNo: verified.refId ?? null,
            paidAt,
            description: verified.bankName ? `کارت ${verified.bankName}` : null,
            gatewayAuthority: session.authority,
            cardPan: verified.cardPan ?? null,
            createdById: actor.id,
            reviewedAt: new Date(),
          },
        })
        await this.addEvent(tx, order.id, `پرداخت آنلاین ${rial(amount)} با موفقیت انجام شد`, actor, {
          note: `شماره مرجع ${verified.refId ?? '—'}`,
        })
        if (kind) {
          await this.afterPaymentChange(tx, order.id, actor, notices, { approvedAmount: amount })
        } else {
          // The order was canceled / completed while the buyer was on the gateway page: keep the money as account credit.
          await tx.ledgerEntry.create({
            data: {
              customerId: order.customerId,
              orderId: order.id,
              type: 'CREDIT',
              reason: 'MANUAL',
              amount,
              description: `پرداخت آنلاین پس از بسته شدن سفارش شماره ${order.number}`,
            },
          })
        }
      })
    } catch (error) {
      // A parallel callback already recorded this authority.
      if ((error as { code?: string }).code !== 'P2002') throw error
    }

    audit({ summary: `پرداخت آنلاین ${rial(amount)} سفارش شماره ${order.number} تایید شد (مرجع ${verified.refId ?? '—'})`, entityId: order.id })
    await this.flush(order.id, notices)
    return result(true, 'پرداخت با موفقیت انجام شد', {
      refId: verified.refId ?? null,
      traceNo: verified.traceNo ?? null,
      cardPan: verified.cardPan ?? null,
      bankName: verified.bankName ?? null,
      paidAt: verified.paidAt ?? null,
    })
  }

  private paidExtra(
    session: { refId: string | null; traceNo: string | null; cardPan: string | null; bankName: string | null },
    paidAt: Date | null,
  ): Partial<GatewayPaymentResult> {
    return { refId: session.refId, traceNo: session.traceNo, cardPan: session.cardPan, bankName: session.bankName, paidAt }
  }

  async reviewPayment(paymentId: string, approve: boolean, note: string | null, actor: Actor, audit: AuditFn) {
    const payment = await this.prisma.payment.findUnique({ where: { id: paymentId }, include: { order: true } })
    if (!payment) throw new ApiException(404, 'پرداخت یافت نشد')
    const revoking = !approve && payment.status === 'APPROVED'
    if (payment.status !== 'PENDING' && !revoking) throw new ApiException(409, 'این پرداخت قبلاً بررسی شده است')
    if (revoking && ['CANCELED', 'COMPLETED'].includes(payment.order.status)) {
      throw new ApiException(409, 'پس از تکمیل یا لغو سفارش امکان لغو تایید پرداخت وجود ندارد')
    }
    if (!approve && !note) throw ApiException.validation({ note: 'علت عدم تایید را وارد کنید' })

    const notices: Notice[] = []
    await this.prisma.$transaction(async (tx) => {
      await tx.payment.update({
        where: { id: paymentId },
        data: {
          status: approve ? 'APPROVED' : 'REJECTED',
          reviewedById: actor.id,
          reviewedAt: new Date(),
          reviewNote: note,
        },
      })
      if (revoking && payment.method === 'CREDIT') {
        await tx.ledgerEntry.deleteMany({ where: { paymentId, reason: 'CREDIT_USED' } })
      }
      const amount = payment.amount.toNumber()
      await this.addEvent(
        tx,
        payment.orderId,
        revoking ? `تایید پرداخت ${rial(amount)} لغو شد` : `پرداخت ${rial(amount)} ${approve ? 'تایید شد' : 'تایید نشد'}`,
        actor,
        { note },
      )
      if (!approve) notices.push({ event: 'PAYMENT_REJECTED', vars: { amount, note } })
      await this.afterPaymentChange(tx, payment.orderId, actor, notices, { approvedAmount: approve ? amount : undefined })
    })
    audit({
      summary: revoking
        ? `لغو تایید پرداخت ${rial(payment.amount.toNumber())} سفارش شماره ${payment.order.number}`
        : `${approve ? 'تایید' : 'عدم تایید'} پرداخت ${rial(payment.amount.toNumber())} سفارش شماره ${payment.order.number}`,
      entityId: payment.orderId,
    })
    await this.flush(payment.orderId, notices)
    return this.detail(payment.orderId, actor)
  }

  async listPayments(rawQuery: RawQuery) {
    const query = parsePageQuery(rawQuery)
    const status = queryString(rawQuery, 'status')
    const where: Prisma.PaymentWhereInput = {
      ...(status === 'PENDING' || status === 'APPROVED' || status === 'REJECTED' ? { status } : {}),
      ...(query.search
        ? {
            OR: [
              { order: { customer: { name: { contains: query.search, mode: 'insensitive' } } } },
              { referenceNo: { contains: query.search } },
              ...(/^\d{1,9}$/.test(query.search) ? [{ order: { number: Number(query.search) } }] : []),
            ],
          }
        : {}),
    }
    const orderBy = resolveOrderBy<Prisma.PaymentOrderByWithRelationInput>(
      query,
      {
        createdAt: (dir) => ({ createdAt: dir }),
        amount: (dir) => ({ amount: dir }),
      },
      { createdAt: status === 'PENDING' ? 'asc' : 'desc' },
      { id: 'asc' },
    )
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.payment.count({ where }),
      this.prisma.payment.findMany({
        where,
        orderBy,
        skip: query.skip,
        take: query.pageSize,
        include: { order: { select: { id: true, number: true, payableAmount: true, finalPayable: true, customer: { select: { name: true } } } } },
      }),
    ])
    return toPaged(
      rows.map((p) => ({
        id: p.id,
        orderId: p.orderId,
        orderNumber: p.order.number,
        customerName: p.order.customer.name,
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

  /**
   * Re-evaluates the order after a payment or amount changed: issues the remittance when the approved payments cover
   * the pre-invoice, keeps PAYMENT_REVIEW / AWAITING_PAYMENT in sync, and settles the account after weighing.
   */
  private async afterPaymentChange(
    tx: Prisma.TransactionClient,
    orderId: string,
    actor: Actor | null,
    notices: Notice[],
    options: { approvedAmount?: number; quiet?: boolean } = {},
  ) {
    const order = await tx.order.findUniqueOrThrow({ where: { id: orderId }, include: { payments: true } })
    const approved = sumApproved(order.payments)
    const pending = order.payments.filter((p) => p.status === 'PENDING').length

    if (PRE_REMITTANCE.includes(order.status)) {
      const payable = order.payableAmount.toNumber()
      if (approved >= payable) {
        const number = await this.settings.nextRemittanceNumber(tx)
        await tx.order.update({
          where: { id: orderId },
          data: { status: 'REMITTANCE_ISSUED', remittanceNumber: number, remittanceIssuedAt: new Date() },
        })
        await this.addEvent(tx, orderId, `پرداخت تکمیل شد و حواله شماره ${number} صادر شد`, actor, {
          status: 'REMITTANCE_ISSUED',
        })
        notices.splice(0, notices.length, ...notices.filter((n) => n.event === 'ITEMS_UPDATED'))
        notices.push({ event: 'REMITTANCE_ISSUED', vars: { remittance: number } })
        return
      }
      const next: OrderStatus = pending > 0 ? 'PAYMENT_REVIEW' : 'AWAITING_PAYMENT'
      if (next !== order.status) {
        await tx.order.update({ where: { id: orderId }, data: { status: next } })
        if (!options.quiet) await this.addEvent(tx, orderId, ORDER_STATUS_TITLES[next], null, { status: next })
      }
      if (options.approvedAmount) {
        notices.push({
          event: 'PAYMENT_APPROVED',
          vars: { amount: options.approvedAmount, remaining: Math.max(0, payable - approved) },
        })
      }
      return
    }

    // A previously approved prepayment was revoked: pull the order back before loading continues unpaid.
    if (['REMITTANCE_ISSUED', 'LOADING'].includes(order.status)) {
      const payable = order.payableAmount.toNumber()
      if (approved < payable) {
        const next: OrderStatus = pending > 0 ? 'PAYMENT_REVIEW' : 'AWAITING_PAYMENT'
        await tx.order.update({
          where: { id: orderId },
          data: { status: next, remittanceNumber: null, remittanceIssuedAt: null },
        })
        await this.addEvent(tx, orderId, ORDER_STATUS_TITLES[next], actor, { status: next })
      }
      return
    }

    if (order.finalPayable !== null && ['AWAITING_SETTLEMENT', 'EXIT_ALLOWED'].includes(order.status)) {
      const before = order.status
      const result = await this.recomputeSettlement(tx, orderId, actor)
      if (result.status === 'EXIT_ALLOWED' && before !== 'EXIT_ALLOWED') notices.push({ event: 'EXIT_ALLOWED' })
      else if (options.approvedAmount) {
        notices.push({
          event: 'PAYMENT_APPROVED',
          vars: { amount: options.approvedAmount, remaining: Math.max(0, result.balance) },
        })
      }
    }
  }

  /**
   * Settles a weighed order: balance = final amount - approved payments. A negative balance becomes buyer credit,
   * a positive one blocks the exit (unless finance released it, then it becomes a debt on the account).
   */
  private async recomputeSettlement(tx: Prisma.TransactionClient, orderId: string, actor: Actor | null) {
    const order = await tx.order.findUniqueOrThrow({ where: { id: orderId }, include: { payments: true } })
    const balance = order.finalPayable!.toNumber() - sumApproved(order.payments)

    await tx.ledgerEntry.deleteMany({ where: { orderId, reason: 'ORDER_BALANCE' } })
    if (balance < 0) {
      await tx.ledgerEntry.create({
        data: {
          customerId: order.customerId,
          orderId,
          type: 'CREDIT',
          reason: 'ORDER_BALANCE',
          amount: -balance,
          description: `اضافه‌پرداخت سفارش شماره ${order.number}`,
        },
      })
    } else if (balance > 0 && order.exitReleasedAt) {
      await tx.ledgerEntry.create({
        data: {
          customerId: order.customerId,
          orderId,
          type: 'DEBIT',
          reason: 'ORDER_BALANCE',
          amount: balance,
          description: `بدهی سفارش شماره ${order.number} (خروج با مجوز مالی)`,
        },
      })
    }

    let status = order.status
    if (['LOADING', 'AWAITING_SETTLEMENT', 'EXIT_ALLOWED'].includes(order.status)) {
      status = balance > 0 && !order.exitReleasedAt ? 'AWAITING_SETTLEMENT' : 'EXIT_ALLOWED'
      if (status !== order.status) {
        await tx.order.update({ where: { id: orderId }, data: { status } })
        await this.addEvent(
          tx,
          orderId,
          status === 'EXIT_ALLOWED' ? 'تسویه انجام شد و مجوز خروج صادر شد' : 'در انتظار تسویه مبلغ نهایی',
          actor,
          { status },
        )
      }
    }
    return { balance, status }
  }

  // ------------------------------------------------------------ remittance

  async updateRemittance(id: string, number: string, actor: Actor, audit: AuditFn) {
    const order = await this.findOrder(id)
    if (order.status === 'CANCELED' || PRE_REMITTANCE.includes(order.status)) {
      throw new ApiException(409, 'ابتدا باید پرداخت تایید و حواله صادر شود')
    }
    const duplicate = await this.prisma.order.findFirst({ where: { remittanceNumber: number, NOT: { id } } })
    if (duplicate) throw ApiException.validation({ number: 'این شماره حواله قبلاً برای سفارش دیگری ثبت شده است' })
    await this.prisma.$transaction(async (tx) => {
      await tx.order.update({ where: { id }, data: { remittanceNumber: number } })
      await this.addEvent(tx, id, `شماره حواله به ${number} تغییر کرد`, actor)
    })
    audit({ summary: `ویرایش شماره حواله سفارش شماره ${order.number} (${number})`, entityId: id })
    return this.detail(id, actor)
  }

  // ------------------------------------------------------------ drivers

  async addOrderDriver(
    id: string,
    dto: AddOrderDriverDto,
    actor: Actor,
    scopeCustomerId: string | undefined,
    audit: AuditFn,
  ) {
    const order = await this.findOrder(id, scopeCustomerId)
    this.requireStatus(order.status, ['REMITTANCE_ISSUED', 'LOADING'], 'ثبت راننده فقط پس از صدور حواله و تا پایان بارگیری ممکن است')

    let data: { name: string; nationalId: string | null; phone: string; plate: string; vehicleType: string | null }
    let driverId: string | null = null
    if (dto.driverId) {
      // A buyer may only use his own drivers; staff may pick any saved driver.
      const saved = await this.prisma.driver.findFirst({
        where: { id: dto.driverId, ...(scopeCustomerId ? { customerId: scopeCustomerId } : {}) },
      })
      if (!saved) throw ApiException.validation({ driverId: 'راننده انتخاب‌شده یافت نشد' })
      driverId = saved.id
      data = { name: saved.name, nationalId: saved.nationalId, phone: saved.phone, plate: saved.plate, vehicleType: saved.vehicleType }
    } else if (dto.driver) {
      const phone = normalizePhone(dto.driver.phone)
      if (!phone || !/^09\d{9}$/.test(phone)) throw ApiException.validation({ 'driver.phone': 'شماره موبایل معتبر نیست' })
      data = {
        name: dto.driver.name,
        nationalId: dto.driver.nationalId ?? null,
        phone,
        plate: dto.driver.plate,
        vehicleType: dto.driver.vehicleType ?? null,
      }
    } else {
      throw ApiException.validation({ driverId: 'راننده را انتخاب یا اطلاعات او را وارد کنید' })
    }

    const duplicate = order.drivers.find((d) => d.status !== 'REJECTED' && d.plate === data.plate && d.phone === data.phone)
    if (duplicate) throw new ApiException(409, 'این راننده قبلاً برای این سفارش ثبت شده است')

    await this.prisma.$transaction(async (tx) => {
      if (!driverId) {
        const existing = await tx.driver.findFirst({
          where: {
            customerId: order.customerId,
            ...(data.nationalId ? { nationalId: data.nationalId } : { plate: data.plate, phone: data.phone }),
          },
        })
        driverId = (existing ?? (await tx.driver.create({ data: { ...data, customerId: order.customerId } }))).id
      }
      await tx.orderDriver.create({ data: { ...data, orderId: id, driverId } })
      await this.addEvent(tx, id, `راننده «${data.name}» (پلاک ${data.plate}) معرفی شد`, actor, {
        note: 'در انتظار تایید واحد رانندگان',
      })
    })
    audit({ summary: `ثبت راننده «${data.name}» برای سفارش شماره ${order.number}`, entityId: id })
    return this.detail(id, actor, scopeCustomerId)
  }

  /** A driver can be corrected until loading ends; the edited driver is sent to the drivers unit for review again. */
  async updateOrderDriver(
    id: string,
    orderDriverId: string,
    dto: DriverInputDto,
    actor: Actor,
    scopeCustomerId: string | undefined,
    audit: AuditFn,
  ) {
    const order = await this.findOrder(id, scopeCustomerId)
    this.requireStatus(order.status, ['REMITTANCE_ISSUED', 'LOADING'], 'ویرایش راننده فقط پس از صدور حواله و تا پایان بارگیری ممکن است')
    const driver = order.drivers.find((d) => d.id === orderDriverId)
    if (!driver) throw new ApiException(404, 'راننده یافت نشد')

    const phone = normalizePhone(dto.phone)
    if (!phone || !/^09\d{9}$/.test(phone)) throw ApiException.validation({ phone: 'شماره موبایل معتبر نیست' })
    const duplicate = order.drivers.find(
      (d) => d.id !== orderDriverId && d.status !== 'REJECTED' && d.plate === dto.plate && d.phone === phone,
    )
    if (duplicate) throw new ApiException(409, 'این راننده قبلاً برای این سفارش ثبت شده است')

    await this.prisma.$transaction(async (tx) => {
      await tx.orderDriver.update({
        where: { id: orderDriverId },
        data: {
          name: dto.name,
          nationalId: dto.nationalId ?? null,
          phone,
          plate: dto.plate,
          vehicleType: dto.vehicleType ?? null,
          status: 'PENDING',
          reviewNote: null,
          reviewedById: null,
          reviewedAt: null,
        },
      })
      await this.addEvent(tx, id, `مشخصات راننده «${dto.name}» (پلاک ${dto.plate}) ویرایش شد`, actor, {
        note: 'در انتظار تایید واحد رانندگان',
      })
    })
    audit({ summary: `ویرایش راننده «${dto.name}» سفارش شماره ${order.number}`, entityId: id })
    return this.detail(id, actor, scopeCustomerId)
  }

  async removeOrderDriver(id: string, orderDriverId: string, actor: Actor, scopeCustomerId: string | undefined, audit: AuditFn) {
    const order = await this.findOrder(id, scopeCustomerId)
    const driver = order.drivers.find((d) => d.id === orderDriverId)
    if (!driver) throw new ApiException(404, 'راننده یافت نشد')
    if (actor.isBuyer) {
      this.requireStatus(order.status, ['REMITTANCE_ISSUED', 'LOADING'], 'حذف راننده فقط پس از صدور حواله و تا پایان بارگیری ممکن است')
    }
    await this.prisma.$transaction(async (tx) => {
      await tx.orderDriver.delete({ where: { id: orderDriverId } })
      await this.addEvent(tx, id, `راننده «${driver.name}» از سفارش حذف شد`, actor)
    })
    audit({ summary: `حذف راننده «${driver.name}» از سفارش شماره ${order.number}`, entityId: id })
    return this.detail(id, actor, scopeCustomerId)
  }

  async reviewOrderDriver(orderDriverId: string, approve: boolean, note: string | null, actor: Actor, audit: AuditFn) {
    const driver = await this.prisma.orderDriver.findUnique({
      where: { id: orderDriverId },
      include: { order: true },
    })
    if (!driver) throw new ApiException(404, 'راننده یافت نشد')
    if (['COMPLETED', 'CANCELED'].includes(driver.order.status)) throw new ApiException(409, 'سفارش بسته شده است')
    if (!approve && !note) throw ApiException.validation({ note: 'علت رد راننده را وارد کنید' })

    const notices: Notice[] = []
    await this.prisma.$transaction(async (tx) => {
      await tx.orderDriver.update({
        where: { id: orderDriverId },
        data: { status: approve ? 'APPROVED' : 'REJECTED', reviewNote: note, reviewedById: actor.id, reviewedAt: new Date() },
      })
      await this.addEvent(tx, driver.orderId, `راننده «${driver.name}» ${approve ? 'تایید شد' : 'رد شد'}`, actor, { note })
      notices.push({
        event: approve ? 'DRIVER_APPROVED' : 'DRIVER_REJECTED',
        vars: { driver: driver.name, plate: driver.plate, note },
      })
      if (approve && driver.order.status === 'REMITTANCE_ISSUED') {
        await tx.order.update({ where: { id: driver.orderId }, data: { status: 'LOADING' } })
        await this.addEvent(tx, driver.orderId, 'آماده بارگیری و توزین', actor, { status: 'LOADING' })
      }
    })
    audit({
      summary: `${approve ? 'تایید' : 'رد'} راننده «${driver.name}» سفارش شماره ${driver.order.number}`,
      entityId: driver.orderId,
    })
    await this.flush(driver.orderId, notices)
    return this.detail(driver.orderId, actor)
  }

  /** Staff lookup of every saved driver of every customer (for the "تعیین راننده" dialog). */
  async searchSavedDrivers(rawQuery: RawQuery) {
    const search = (queryString(rawQuery, 'search') ?? '').trim()
    const where: Prisma.DriverWhereInput = search
      ? {
          OR: [
            { name: { contains: search, mode: 'insensitive' } },
            { plate: { contains: search, mode: 'insensitive' } },
            { phone: { contains: search } },
            { nationalId: { contains: search } },
            { customer: { name: { contains: search, mode: 'insensitive' } } },
          ],
        }
      : {}
    const rows = await this.prisma.driver.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: 30,
      include: { customer: { select: { name: true } } },
    })
    return rows.map((d) => ({
      id: d.id,
      name: d.name,
      nationalId: d.nationalId,
      phone: d.phone,
      plate: d.plate,
      vehicleType: d.vehicleType,
      customerName: d.customer.name,
    }))
  }

  async listOrderDrivers(rawQuery: RawQuery) {
    const query = parsePageQuery(rawQuery)
    const status = queryString(rawQuery, 'status')
    const where: Prisma.OrderDriverWhereInput = {
      order: { status: { not: 'CANCELED' } },
      ...(status === 'PENDING' || status === 'APPROVED' || status === 'REJECTED' ? { status } : {}),
      ...(query.search
        ? {
            OR: [
              { name: { contains: query.search, mode: 'insensitive' } },
              { plate: { contains: query.search, mode: 'insensitive' } },
              { phone: { contains: query.search } },
              { order: { remittanceNumber: { contains: query.search } } },
              { order: { customer: { name: { contains: query.search, mode: 'insensitive' } } } },
            ],
          }
        : {}),
    }
    const orderBy = resolveOrderBy<Prisma.OrderDriverOrderByWithRelationInput>(
      query,
      { createdAt: (dir) => ({ createdAt: dir }), name: (dir) => ({ name: dir }) },
      { createdAt: status === 'PENDING' ? 'asc' : 'desc' },
      { id: 'asc' },
    )
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.orderDriver.count({ where }),
      this.prisma.orderDriver.findMany({
        where,
        orderBy,
        skip: query.skip,
        take: query.pageSize,
        include: {
          order: { select: { id: true, number: true, remittanceNumber: true, customer: { select: { name: true } } } },
        },
      }),
    ])
    return toPaged(
      rows.map((d) => ({
        id: d.id,
        orderId: d.orderId,
        orderNumber: d.order.number,
        remittanceNumber: d.order.remittanceNumber,
        customerName: d.order.customer.name,
        name: d.name,
        nationalId: d.nationalId,
        phone: d.phone,
        plate: d.plate,
        vehicleType: d.vehicleType,
        status: d.status,
        reviewNote: d.reviewNote,
        createdAt: d.createdAt,
      })),
      total,
      query,
    )
  }

  // ------------------------------------------------------------ weighing & settlement

  async recordWeighing(id: string, dto: RecordWeighingDto, actor: Actor, audit: AuditFn) {
    const order = await this.findOrder(id)
    this.requireStatus(order.status, ['LOADING', 'AWAITING_SETTLEMENT', 'EXIT_ALLOWED'], 'توزین فقط پس از تایید راننده و پیش از تکمیل سفارش ممکن است')
    if (!order.drivers.some((d) => d.status === 'APPROVED')) {
      throw new ApiException(409, 'ابتدا باید حداقل یک راننده تایید شود')
    }
    const item = order.items.find((i) => i.id === dto.orderItemId)
    if (!item) throw ApiException.validation({ orderItemId: 'کالا در این سفارش وجود ندارد' })
    if (dto.ticketFileId) {
      const file = await this.prisma.fileRecord.findUnique({ where: { id: dto.ticketFileId } })
      if (!file) throw ApiException.validation({ ticketFileId: 'فایل قبض باسکول یافت نشد' })
    }
    const weightKg = round3(dto.weightKg)
    const edit = Boolean(item.weighing)
    await this.prisma.$transaction(async (tx) => {
      await tx.weighing.upsert({
        where: { orderItemId: item.id },
        update: { weightKg, ticketFileId: dto.ticketFileId ?? null, note: dto.note ?? null, recordedById: actor.id },
        create: {
          orderId: id,
          orderItemId: item.id,
          weightKg,
          ticketFileId: dto.ticketFileId ?? null,
          note: dto.note ?? null,
          recordedById: actor.id,
        },
      })
      await tx.orderItem.update({
        where: { id: item.id },
        data: { actualWeightKg: weightKg, finalAmount: money(weightKg, item.pricePerKg) },
      })
      await this.addEvent(
        tx,
        id,
        `وزن دقیق «${item.productName}» ${edit ? 'اصلاح' : 'ثبت'} شد: ${kg(weightKg)}`,
        actor,
        { note: edit && item.weighing ? `وزن قبلی: ${kg(item.weighing.weightKg.toNumber())}` : null },
      )
    })
    audit({
      summary: `${edit ? 'اصلاح' : 'ثبت'} وزن دقیق «${item.productName}» سفارش شماره ${order.number}: ${kg(weightKg)}`,
      entityId: id,
    })
    return this.detail(id, actor)
  }

  async removeWeighing(id: string, orderItemId: string, actor: Actor, audit: AuditFn) {
    const order = await this.findOrder(id)
    this.requireStatus(order.status, ['LOADING', 'AWAITING_SETTLEMENT'], 'در این مرحله امکان حذف وزن وجود ندارد')
    const item = order.items.find((i) => i.id === orderItemId)
    if (!item?.weighing) throw new ApiException(404, 'وزنی ثبت نشده است')
    await this.prisma.$transaction(async (tx) => {
      await tx.weighing.delete({ where: { id: item.weighing!.id } })
      // Back to the default: the exact weight equals the approximate one.
      await tx.orderItem.update({
        where: { id: item.id },
        data: { actualWeightKg: item.approxWeightKg, finalAmount: item.approxAmount },
      })
      await this.addEvent(tx, id, `وزن دقیق «${item.productName}» حذف شد`, actor)
    })
    audit({ summary: `حذف وزن دقیق «${item.productName}» سفارش شماره ${order.number}`, entityId: id })
    return this.detail(id, actor)
  }

  /**
   * Confirms the exact weights of all items: the order's exact weight is the sum of its items' exact weights,
   * the final amount is computed from them and the account is settled.
   */
  async finalize(id: string, actor: Actor, audit: AuditFn) {
    const order = await this.findOrder(id)
    this.requireStatus(order.status, ['LOADING', 'AWAITING_SETTLEMENT', 'EXIT_ALLOWED'], 'تایید وزن نهایی فقط در مرحله بارگیری و تسویه ممکن است')
    // Without a weighing the exact weight is the default one (= approximate weight, kept in `actualWeightKg`).
    const exactKg = (i: (typeof order.items)[number]) => (i.weighing ?? { weightKg: i.actualWeightKg ?? i.approxWeightKg }).weightKg.toNumber()

    const total = round3(order.items.reduce((s, i) => s + exactKg(i), 0))
    const notices: Notice[] = []
    const result = await this.prisma.$transaction(async (tx) => {
      let finalSubtotal = 0
      for (const item of order.items) {
        const actualWeightKg = exactKg(item)
        const finalAmount = money(actualWeightKg, item.pricePerKg)
        finalSubtotal += finalAmount
        await tx.orderItem.update({ where: { id: item.id }, data: { actualWeightKg, finalAmount } })
      }
      const finalVatAmount = vatOf(finalSubtotal, order.vatPercent.toNumber())
      const finalPayable = finalSubtotal + finalVatAmount
      await tx.order.update({
        where: { id },
        data: { actualWeightKg: total, finalSubtotal, finalVatAmount, finalPayable, finalizedAt: new Date() },
      })
      await this.addEvent(tx, id, `وزن نهایی ${kg(total)} و مبلغ نهایی ${rial(finalPayable)} ثبت شد`, actor)
      const settlement = await this.recomputeSettlement(tx, id, actor)
      const event: SmsEvent =
        settlement.balance > 0 ? 'FINALIZED_DEBT' : settlement.balance < 0 ? 'FINALIZED_CREDIT' : 'FINALIZED_EQUAL'
      notices.push({ event, vars: { weight: kg(total), total: finalPayable, balance: Math.abs(settlement.balance) } })
      if (settlement.status === 'EXIT_ALLOWED') notices.push({ event: 'EXIT_ALLOWED' })
      return settlement
    })
    audit({ summary: `ثبت وزن نهایی سفارش شماره ${order.number}: ${kg(total)}`, entityId: id })
    await this.flush(id, notices)
    void result
    return this.detail(id, actor)
  }

  async releaseExit(id: string, reason: string, actor: Actor, audit: AuditFn) {
    const order = await this.findOrder(id)
    this.requireStatus(order.status, ['AWAITING_SETTLEMENT'], 'مجوز خروج دستی فقط برای سفارش در انتظار تسویه صادر می‌شود')
    await this.prisma.$transaction(async (tx) => {
      await tx.order.update({
        where: { id },
        data: { exitReleasedById: actor.id, exitReleasedAt: new Date(), exitReleaseReason: reason },
      })
      await this.addEvent(tx, id, 'مجوز خروج با وجود مانده بدهی صادر شد', actor, { note: reason })
      await this.recomputeSettlement(tx, id, actor)
    })
    audit({ summary: `صدور مجوز خروج سفارش شماره ${order.number} (${reason})`, entityId: id })
    await this.flush(id, [{ event: 'EXIT_ALLOWED' }])
    return this.detail(id, actor)
  }

  async complete(id: string, actor: Actor, audit: AuditFn) {
    const order = await this.findOrder(id)
    this.requireStatus(order.status, ['EXIT_ALLOWED'], 'سفارش هنوز مجوز خروج ندارد')
    await this.prisma.$transaction(async (tx) => {
      await tx.order.update({ where: { id }, data: { status: 'COMPLETED', completedAt: new Date() } })
      await this.addEvent(tx, id, 'خروج بار انجام شد و سفارش تکمیل شد', actor, { status: 'COMPLETED' })
    })
    audit({ summary: `تکمیل سفارش شماره ${order.number}`, entityId: id })
    await this.flush(id, [{ event: 'COMPLETED' }])
    return this.detail(id, actor)
  }

  // ------------------------------------------------------------ ledger

  async customerLedger(customerId: string) {
    const customer = await this.prisma.customer.findUnique({ where: { id: customerId } })
    if (!customer) throw new ApiException(404, 'مشتری یافت نشد')
    const entries = await this.prisma.ledgerEntry.findMany({
      where: { customerId },
      orderBy: { createdAt: 'desc' },
      take: 200,
      include: { order: { select: { number: true } } },
    })
    return {
      balance: await this.customerBalance(this.prisma, customerId),
      entries: entries.map((e) => ({
        id: e.id,
        type: e.type,
        amount: e.amount.toNumber(),
        description: e.description,
        orderNumber: e.order?.number ?? null,
        createdAt: e.createdAt,
      })),
    }
  }
}
