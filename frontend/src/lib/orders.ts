import { formatKg, formatRial } from '@/lib/format'
import type { DriverStatus, OrderDetail, OrderItemRecord, OrderStatus, PaymentMethod, PaymentStatus } from '@/types'

/** Exact weight of a line: the recorded weighing, otherwise the default (equal to the approximate weight). */
export const exactWeightKg = (item: Pick<OrderItemRecord, 'weighing' | 'actualWeightKg' | 'approxWeightKg'>) =>
  item.weighing?.weightKg ?? item.actualWeightKg ?? item.approxWeightKg

/** True when the exact weight of a line differs from its approximate weight. */
export const weightDiffers = (item: Pick<OrderItemRecord, 'weighing' | 'actualWeightKg' | 'approxWeightKg'>) =>
  Math.abs(exactWeightKg(item) - item.approxWeightKg) > 0.0005

/** Absolute difference (kg) between the exact and approximate weights of a line. */
export const weightDiffAbsKg = (item: Pick<OrderItemRecord, 'weighing' | 'actualWeightKg' | 'approxWeightKg'>) =>
  Math.abs(exactWeightKg(item) - item.approxWeightKg)

/** Weight difference (kg) between the exact and approximate weights of the whole order. */
function weightDiffKg(items: OrderItemRecord[]) {
  const net = items.reduce((s, i) => s + (exactWeightKg(i) - i.approxWeightKg), 0)
  if (Math.abs(net) > 0.0005) return Math.abs(net)
  return items.reduce((s, i) => s + Math.abs(exactWeightKg(i) - i.approxWeightKg), 0)
}

export type Tone = 'primary' | 'success' | 'danger' | 'warning' | 'info' | 'neutral'

export const STATUS_META: Record<OrderStatus, { title: string; tone: Tone }> = {
  AWAITING_PAYMENT: { title: 'در انتظار پرداخت', tone: 'warning' },
  PAYMENT_REVIEW: { title: 'در انتظار تایید مالی', tone: 'info' },
  REMITTANCE_ISSUED: { title: 'حواله صادر شد', tone: 'primary' },
  LOADING: { title: 'بارگیری و توزین', tone: 'primary' },
  AWAITING_SETTLEMENT: { title: 'در انتظار تسویه', tone: 'warning' },
  EXIT_ALLOWED: { title: 'مجوز خروج صادر شد', tone: 'success' },
  COMPLETED: { title: 'تکمیل شده', tone: 'success' },
  CANCELED: { title: 'لغو شده', tone: 'danger' },
}

export const STATUS_OPTIONS = (Object.keys(STATUS_META) as OrderStatus[]).map((value) => ({ value, label: STATUS_META[value].title }))

export const ORDER_STEPS = [
  { title: 'ثبت سفارش', description: 'پیش‌فاکتور صادر شد' },
  { title: 'پرداخت', description: 'پرداخت و تایید واحد مالی' },
  { title: 'حواله و راننده', description: 'صدور حواله و تایید راننده' },
  { title: 'بارگیری و توزین', description: 'وزن‌کشی در باسکول' },
  { title: 'تسویه', description: 'محاسبه مبلغ نهایی و تسویه' },
  { title: 'خروج بار', description: 'مجوز خروج و تکمیل' },
] as const

/** Index of the step the order is currently at (`ORDER_STEPS.length` when everything is done, -1 when canceled). */
export function currentStep(status: OrderStatus) {
  switch (status) {
    case 'AWAITING_PAYMENT':
    case 'PAYMENT_REVIEW':
      return 1
    case 'REMITTANCE_ISSUED':
      return 2
    case 'LOADING':
      return 3
    case 'AWAITING_SETTLEMENT':
      return 4
    case 'EXIT_ALLOWED':
      return 5
    case 'COMPLETED':
      return ORDER_STEPS.length
    case 'CANCELED':
      return -1
  }
}

export const PAYMENT_METHOD_LABEL: Record<PaymentMethod, string> = {
  RECEIPT: 'فیش بانکی / کارت‌به‌کارت',
  GATEWAY: 'درگاه پرداخت آنلاین',
  CREDIT: 'کسر از اعتبار حساب',
  CASH_CHEQUE: 'نقد / چک',
}

/** Per-transaction limits of the online gateway (Rial); mirrors `backend/src/gateway/gateway.constants.ts`. */
export const GATEWAY_LIMITS = { min: 10_000, max: 1_000_000_000 } as const

export const PAYMENT_STATUS_META: Record<PaymentStatus, { title: string; tone: Tone }> = {
  PENDING: { title: 'در انتظار تایید', tone: 'warning' },
  APPROVED: { title: 'تایید شده', tone: 'success' },
  REJECTED: { title: 'تایید نشد', tone: 'danger' },
}

export const DRIVER_STATUS_META: Record<DriverStatus, { title: string; tone: Tone }> = {
  PENDING: { title: 'در انتظار تایید', tone: 'warning' },
  APPROVED: { title: 'تایید شده', tone: 'success' },
  REJECTED: { title: 'رد شده', tone: 'danger' },
}

/** One sentence telling the buyer what is happening and what (if anything) is expected from them. */
export function buyerHint(order: Pick<OrderDetail, 'status' | 'balance' | 'drivers' | 'items'>) {
  switch (order.status) {
    case 'AWAITING_PAYMENT':
      return 'برای صدور حواله، لطفاً نسبت به پرداخت مبلغ پیش‌فاکتور اقدام نمایید. شما می‌توانید به‌صورت آنلاین این مبلغ را پرداخت نموده یا از طریق بارگذاری فیش بانکی، پرداخت خود را تکمیل نمایید.'
    case 'PAYMENT_REVIEW':
      return 'پرداخت شما ثبت شد. پس از تایید واحد مالی، حواله صادر می‌شود.'
    case 'REMITTANCE_ISSUED':
      return order.drivers.length
        ? 'راننده معرفی‌شده در انتظار تایید واحد رانندگان است. در صورت نیاز راننده دیگری اضافه کنید.'
        : 'حواله صادر شد. مشخصات راننده یا رانندگان را ثبت کنید تا برای بارگیری تایید شوند.'
    case 'LOADING':
      return 'سفارش شما آماده تحویل می‌باشد، خواهشمند است نسبت به ارسال رانندگان خود تا سه روز آینده جهت انجام فرایند بارگیری اقدام نمایید.'
    case 'AWAITING_SETTLEMENT':
      if (order.balance > 0 && order.items.some(weightDiffers)) {
        return `در سفارش شما بین وزن تقریبی کالاها با وزن دقیق آن‌ها اختلافی در حدود ${formatKg(weightDiffKg(order.items))} وجود دارد. خواهشمند است جهت تکمیل سفارش و صدور مجوز خروج، مبلغ مانده ${formatRial(Math.round(order.balance))} را پرداخت نمایید.`
      }
      return order.balance > 0
        ? `وزن نهایی ثبت شد. برای صدور مجوز خروج، مبلغ مانده (${formatRial(Math.round(order.balance))}) را پرداخت کنید.`
        : 'وزن نهایی ثبت شد. پس از تسویه حساب، مجوز خروج صادر می‌شود.'
    case 'EXIT_ALLOWED':
      return 'مجوز خروج صادر شده است. فاکتور نهایی را می‌توانید چاپ کنید.'
    case 'COMPLETED':
      return 'سفارش تکمیل شد. از خرید شما سپاسگزاریم.'
    case 'CANCELED':
      return 'این سفارش لغو شده است.'
  }
}

/** One-line "what happens next" for list cards (the detail page shows the full `buyerHint`). */
export function buyerHintForStatus(status: OrderStatus) {
  switch (status) {
    case 'AWAITING_PAYMENT':
      return 'مرحله بعد: پرداخت و ثبت فیش'
    case 'PAYMENT_REVIEW':
      return 'در انتظار تایید واحد مالی'
    case 'REMITTANCE_ISSUED':
      return 'مرحله بعد: تعیین راننده'
    case 'LOADING':
      return 'بارگیری و توزین در حال انجام است'
    case 'AWAITING_SETTLEMENT':
      return 'مرحله بعد: تسویه مبلغ نهایی'
    case 'EXIT_ALLOWED':
      return 'مجوز خروج صادر شده است'
    case 'COMPLETED':
      return 'تکمیل شده'
    case 'CANCELED':
      return 'لغو شده'
  }
}
