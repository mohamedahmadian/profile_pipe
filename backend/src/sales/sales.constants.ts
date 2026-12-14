import type { OrderStatus } from '@prisma/client'

export const ORDER_STATUS_TITLES: Record<OrderStatus, string> = {
  AWAITING_PAYMENT: 'در انتظار پرداخت',
  PAYMENT_REVIEW: 'در انتظار تایید مالی',
  REMITTANCE_ISSUED: 'حواله صادر شد',
  LOADING: 'در حال بارگیری و توزین',
  AWAITING_SETTLEMENT: 'در انتظار تسویه',
  EXIT_ALLOWED: 'مجوز خروج صادر شد',
  COMPLETED: 'تکمیل شده',
  CANCELED: 'لغو شده',
}

/** Settings stored in the Setting table (key/value). */
export const SALES_KEYS = {
  vatPercent: 'sales.vatPercent',
  priceExpiryTime: 'sales.priceExpiryTime',
  remittanceCounter: 'sales.remittanceCounter',
  sellerName: 'sales.seller.name',
  sellerNationalId: 'sales.seller.nationalId',
  sellerEconomicCode: 'sales.seller.economicCode',
  sellerPostalCode: 'sales.seller.postalCode',
  sellerPhone: 'sales.seller.phone',
  sellerAddress: 'sales.seller.address',
  bankName: 'sales.bank.name',
  bankOwner: 'sales.bank.owner',
  bankAccount: 'sales.bank.account',
  bankSheba: 'sales.bank.sheba',
  proformaNote: 'sales.proformaNote',
} as const

export const DEFAULT_SALES_SETTINGS = {
  vatPercent: 10,
  priceExpiryTime: '12:00',
  remittanceStart: 100000,
}

export type SmsEvent =
  | 'ORDER_CREATED'
  | 'PAYMENT_RECEIVED'
  | 'PAYMENT_APPROVED'
  | 'PAYMENT_REJECTED'
  | 'ITEMS_UPDATED'
  | 'REMITTANCE_ISSUED'
  | 'DRIVER_APPROVED'
  | 'DRIVER_REJECTED'
  | 'FINALIZED_DEBT'
  | 'FINALIZED_CREDIT'
  | 'FINALIZED_EQUAL'
  | 'EXIT_ALLOWED'
  | 'COMPLETED'
  | 'CANCELED'

/** Default message templates. Placeholders: {customer} {order} {amount} {remaining} {remittance} {driver} {plate} {weight} {total} {balance} {note}. */
export const SMS_EVENTS: { key: SmsEvent; title: string; template: string }[] = [
  { key: 'ORDER_CREATED', title: 'ثبت سفارش', template: '{customer} عزیز، سفارش شماره {order} با مبلغ تقریبی {amount} ریال ثبت شد. لطفاً پرداخت را انجام دهید.' },
  { key: 'PAYMENT_RECEIVED', title: 'ثبت پرداخت', template: 'پرداخت {amount} ریال سفارش {order} ثبت شد و در انتظار تایید واحد مالی است.' },
  { key: 'PAYMENT_APPROVED', title: 'تایید پرداخت', template: 'پرداخت {amount} ریال سفارش {order} تایید شد. مانده قابل پرداخت: {remaining} ریال.' },
  { key: 'PAYMENT_REJECTED', title: 'عدم تایید پرداخت', template: 'پرداخت سفارش {order} تایید نشد. علت: {note}' },
  { key: 'ITEMS_UPDATED', title: 'اصلاح پیش‌فاکتور', template: 'پیش‌فاکتور سفارش {order} اصلاح شد. مبلغ جدید: {amount} ریال.' },
  { key: 'REMITTANCE_ISSUED', title: 'صدور حواله', template: 'حواله شماره {remittance} برای سفارش {order} صادر شد. لطفاً اطلاعات رانندگان را ثبت کنید.' },
  { key: 'DRIVER_APPROVED', title: 'تایید راننده', template: 'راننده {driver} ({plate}) برای سفارش {order} تایید شد.' },
  { key: 'DRIVER_REJECTED', title: 'رد راننده', template: 'راننده {driver} ({plate}) برای سفارش {order} تایید نشد. علت: {note}' },
  { key: 'FINALIZED_DEBT', title: 'توزین نهایی (بدهکار)', template: 'توزین سفارش {order} انجام شد. وزن نهایی {weight} کیلوگرم، مبلغ نهایی {total} ریال. مبلغ {balance} ریال باید پرداخت شود.' },
  { key: 'FINALIZED_CREDIT', title: 'توزین نهایی (بستانکار)', template: 'توزین سفارش {order} انجام شد. وزن نهایی {weight} کیلوگرم، مبلغ نهایی {total} ریال. مبلغ {balance} ریال به حساب شما بستانکار شد.' },
  { key: 'FINALIZED_EQUAL', title: 'توزین نهایی (تسویه)', template: 'توزین سفارش {order} انجام شد. وزن نهایی {weight} کیلوگرم، مبلغ نهایی {total} ریال. حساب شما تسویه است.' },
  { key: 'EXIT_ALLOWED', title: 'مجوز خروج', template: 'مجوز خروج بار سفارش {order} صادر شد.' },
  { key: 'COMPLETED', title: 'تکمیل سفارش', template: 'سفارش {order} تکمیل شد. از خرید شما سپاسگزاریم.' },
  { key: 'CANCELED', title: 'لغو سفارش', template: 'سفارش {order} لغو شد.' },
]

export const smsTemplateKey = (event: SmsEvent) => `sales.sms.${event}`
