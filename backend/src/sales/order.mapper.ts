import type { Prisma } from '@prisma/client'
import { fileUrl } from '../common/constants'
import { ORDER_STATUS_TITLES } from './sales.constants'

export const orderDetailInclude = {
  customer: true,
  createdBy: { select: { fullName: true } },
  items: { orderBy: { id: 'asc' }, include: { weighing: true, product: { select: { logoFileId: true } } } },
  payments: { orderBy: { createdAt: 'asc' } },
  drivers: { orderBy: { createdAt: 'asc' } },
  events: { orderBy: { createdAt: 'asc' } },
} satisfies Prisma.OrderInclude

export const orderListInclude = {
  customer: { select: { id: true, name: true, phone: true } },
  items: { select: { productName: true, bundleCount: true, weighing: { select: { id: true } } }, orderBy: { id: 'asc' } },
  drivers: { select: { status: true } },
} satisfies Prisma.OrderInclude

type Decimalish = Prisma.Decimal | null

export const num = (value: Decimalish | undefined) => (value == null ? null : value.toNumber())

type OrderDetail = Prisma.OrderGetPayload<{ include: typeof orderDetailInclude }>
type OrderListRow = Prisma.OrderGetPayload<{ include: typeof orderListInclude }>

export interface Viewer {
  /** Buyers never see internal finance notes. */
  isBuyer: boolean
}

export function sumApproved(payments: { status: string; amount: Prisma.Decimal }[]) {
  return payments.filter((p) => p.status === 'APPROVED').reduce((sum, p) => sum + p.amount.toNumber(), 0)
}

export function toOrderDetailDto(order: OrderDetail, viewer: Viewer, customerBalance: number | null) {
  const approvedPaid = sumApproved(order.payments)
  const pendingPaid = order.payments.filter((p) => p.status === 'PENDING').reduce((s, p) => s + p.amount.toNumber(), 0)
  const payable = order.payableAmount.toNumber()
  const finalPayable = num(order.finalPayable)
  // Exact weight of every line: the weighing, or the default (= approximate weight) until it is corrected.
  const weighingsTotal = order.items.reduce(
    (s, i) => s + (i.weighing ? i.weighing.weightKg.toNumber() : (i.actualWeightKg ?? i.approxWeightKg).toNumber()),
    0,
  )
  const target = finalPayable ?? payable
  const balance = target - approvedPaid
  const expired = Boolean(order.priceExpiresAt && order.priceExpiresAt < new Date())

  return {
    id: order.id,
    number: order.number,
    status: order.status,
    statusTitle: ORDER_STATUS_TITLES[order.status],
    customer: {
      id: order.customer.id,
      type: order.customer.type,
      name: order.customer.name,
      phone: order.customer.phone,
      nationalId: order.customer.nationalId,
      economicCode: order.customer.economicCode,
      postalCode: order.customer.postalCode,
      address: order.customer.address,
      balance: customerBalance,
    },
    createdByName: order.createdBy?.fullName ?? null,
    createdAt: order.createdAt,
    priceExpiresAt: order.priceExpiresAt,
    isPriceExpired: expired && ['AWAITING_PAYMENT', 'PAYMENT_REVIEW'].includes(order.status),
    vatPercent: order.vatPercent.toNumber(),
    approxWeightKg: order.approxWeightKg.toNumber(),
    subtotal: order.subtotal.toNumber(),
    vatAmount: order.vatAmount.toNumber(),
    payableAmount: payable,
    actualWeightKg: num(order.actualWeightKg),
    finalSubtotal: num(order.finalSubtotal),
    finalVatAmount: num(order.finalVatAmount),
    finalPayable,
    finalizedAt: order.finalizedAt,
    weighingsTotalKg: weighingsTotal,
    approvedPaid,
    pendingPaid,
    /** Positive = the buyer still owes this amount; negative = the buyer has overpaid. */
    balance,
    financeNote: viewer.isBuyer ? null : order.financeNote,
    loadingFeeNote: order.loadingFeeNote,
    buyerNote: order.buyerNote,
    remittanceNumber: order.remittanceNumber,
    remittanceIssuedAt: order.remittanceIssuedAt,
    exitReleasedAt: order.exitReleasedAt,
    exitReleaseReason: order.exitReleaseReason,
    completedAt: order.completedAt,
    canceledAt: order.canceledAt,
    cancelReason: order.cancelReason,
    items: order.items.map((i) => ({
      id: i.id,
      productId: i.productId,
      productName: i.productName,
      productLogoUrl: fileUrl(i.product?.logoFileId),
      bundleCount: i.bundleCount,
      pricePerKg: i.pricePerKg,
      bundleWeightKg: i.bundleWeightKg.toNumber(),
      approxWeightKg: i.approxWeightKg.toNumber(),
      approxAmount: i.approxAmount.toNumber(),
      actualWeightKg: num(i.actualWeightKg),
      finalAmount: num(i.finalAmount),
      weighing: i.weighing
        ? {
            id: i.weighing.id,
            weightKg: i.weighing.weightKg.toNumber(),
            ticketUrl: fileUrl(i.weighing.ticketFileId),
            note: i.weighing.note,
            updatedAt: i.weighing.updatedAt,
          }
        : null,
    })),
    payments: order.payments.map((p) => ({
      id: p.id,
      kind: p.kind,
      method: p.method,
      amount: p.amount.toNumber(),
      status: p.status,
      referenceNo: p.referenceNo,
      receiptFileId: p.receiptFileId,
      receiptUrl: fileUrl(p.receiptFileId),
      cardPan: p.cardPan,
      paidAt: p.paidAt,
      description: p.description,
      reviewNote: p.reviewNote,
      reviewedAt: p.reviewedAt,
      createdAt: p.createdAt,
    })),
    drivers: order.drivers.map((d) => toOrderDriverDto(d)),
    events: order.events.map((e) => ({
      id: e.id,
      status: e.status,
      title: e.title,
      note: e.note,
      actorName: viewer.isBuyer && e.actorId ? null : e.actorName,
      createdAt: e.createdAt,
    })),
  }
}

export function toOrderDriverDto(d: Prisma.OrderDriverGetPayload<object>) {
  return {
    id: d.id,
    name: d.name,
    nationalId: d.nationalId,
    phone: d.phone,
    plate: d.plate,
    vehicleType: d.vehicleType,
    status: d.status,
    reviewNote: d.reviewNote,
    reviewedAt: d.reviewedAt,
    createdAt: d.createdAt,
  }
}

export function toOrderListDto(order: OrderListRow, paid: number) {
  const approvedDrivers = order.drivers.filter((d) => d.status === 'APPROVED')
  return {
    id: order.id,
    number: order.number,
    status: order.status,
    statusTitle: ORDER_STATUS_TITLES[order.status],
    customerId: order.customer.id,
    customerName: order.customer.name,
    customerPhone: order.customer.phone,
    itemsSummary: order.items.map((i) => i.productName),
    itemCount: order.items.length,
    bundleCount: order.items.reduce((s, i) => s + i.bundleCount, 0),
    approxWeightKg: order.approxWeightKg.toNumber(),
    actualWeightKg: num(order.actualWeightKg),
    payableAmount: order.payableAmount.toNumber(),
    finalPayable: num(order.finalPayable),
    paidAmount: paid,
    remittanceNumber: order.remittanceNumber,
    driverCount: order.drivers.length,
    pendingDriverCount: order.drivers.filter((d) => d.status === 'PENDING').length,
    approvedDriverCount: approvedDrivers.length,
    weighedItemCount: order.items.filter((i) => i.weighing).length,
    createdAt: order.createdAt,
  }
}
