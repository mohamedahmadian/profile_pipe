/**
 * Test payment gateway (a local simulation of a Shaparak / Zarinpal style gateway).
 * All amounts are in Rial. Replace `GatewayService` with a real provider adapter in production.
 */

/** The sandbox merchant id the shop uses to talk to the gateway (Zarinpal merchant ids are UUIDs). */
export const GATEWAY_MERCHANT_ID = '9c1f0a52-7a1e-4c1a-9f55-5e7e0a2b7d11'

/** Smallest / largest amount of one card transaction (Rial): 1,000 Toman .. 100,000,000 Toman. */
export const GATEWAY_MIN_AMOUNT = 10_000
export const GATEWAY_MAX_AMOUNT = 1_000_000_000

/** The payer has this long to finish on the gateway page (Shaparak pages time out after a few minutes). */
export const SESSION_TTL_MS = 15 * 60 * 1000
/** A dynamic password («رمز پویا») is valid for 2 minutes and can be requested again after 1 minute. */
export const OTP_TTL_MS = 120 * 1000
export const OTP_RESEND_MS = 60 * 1000
/** Wrong dynamic-password attempts before the card is locked for this session. */
export const MAX_ATTEMPTS = 3
/** A paid session the merchant does not verify within this time is reversed (money returns to the payer). */
export const REVERSAL_AFTER_MS = 30 * 60 * 1000

/** Fee charged to the merchant: 1% with a cap (Rial). */
export const FEE_PERCENT = 1
export const FEE_CAP = 40_000

/** Card validation messages shown on the gateway page. */
export const CARD_MESSAGES = {
  pan: 'شماره کارت نامعتبر است',
  expired: 'تاریخ انقضای کارت گذشته است',
  otpMissing: 'ابتدا رمز پویا را دریافت کنید',
  otpExpired: 'رمز پویا منقضی شده است؛ رمز جدید دریافت کنید',
  otpOtherCard: 'رمز پویا برای این کارت صادر نشده است؛ رمز جدید دریافت کنید',
} as const

/** First 6 digits (BIN) -> issuing bank. */
export const BANK_BINS: Record<string, string> = {
  '603799': 'بانک ملی ایران',
  '589210': 'بانک سپه',
  '627648': 'بانک توسعه صادرات',
  '627961': 'بانک صنعت و معدن',
  '603770': 'بانک کشاورزی',
  '628023': 'بانک مسکن',
  '627760': 'پست بانک ایران',
  '502908': 'بانک توسعه تعاون',
  '627412': 'بانک اقتصاد نوین',
  '622106': 'بانک پارسیان',
  '639194': 'بانک پارسیان',
  '502229': 'بانک پاسارگاد',
  '639347': 'بانک پاسارگاد',
  '627488': 'بانک کارآفرین',
  '621986': 'بانک سامان',
  '639346': 'بانک سینا',
  '639607': 'بانک سرمایه',
  '636214': 'بانک آینده',
  '502806': 'بانک شهر',
  '504706': 'بانک شهر',
  '502938': 'بانک دی',
  '603769': 'بانک صادرات ایران',
  '610433': 'بانک ملت',
  '991975': 'بانک ملت',
  '585983': 'بانک تجارت',
  '627353': 'بانک تجارت',
  '589463': 'بانک رفاه کارگران',
  '627381': 'بانک انصار',
  '639370': 'بانک مهر اقتصاد',
  '606373': 'بانک قرض‌الحسنه مهر ایران',
  '504172': 'بانک رسالت',
  '505416': 'بانک گردشگری',
  '505785': 'بانک ایران زمین',
  '636949': 'بانک حکمت ایرانیان',
  '606256': 'موسسه اعتباری ملل',
  '628157': 'موسسه اعتباری توسعه',
}

export type TestCardOutcome = 'SUCCESS' | 'INSUFFICIENT_FUNDS' | 'RESTRICTED' | 'ISSUER_DOWN'

/**
 * Cards with a fixed outcome. Any other card that passes the Luhn check succeeds.
 * `code` is the ISO 8583 response code banks print on the failed-payment page.
 */
export const TEST_CARDS: { pan: string; outcome: TestCardOutcome; title: string; code?: string; message?: string }[] = [
  { pan: '6037990000000006', outcome: 'SUCCESS', title: 'پرداخت موفق (ملی)' },
  { pan: '6104330000000011', outcome: 'SUCCESS', title: 'پرداخت موفق (ملت)' },
  { pan: '6219860000000027', outcome: 'SUCCESS', title: 'پرداخت موفق (سامان)' },
  { pan: '5022290000000034', outcome: 'INSUFFICIENT_FUNDS', title: 'موجودی ناکافی', code: '51', message: 'موجودی حساب کافی نیست' },
  { pan: '5892100000000040', outcome: 'RESTRICTED', title: 'کارت مسدود', code: '62', message: 'کارت محدود یا مسدود است' },
  { pan: '6273530000000052', outcome: 'ISSUER_DOWN', title: 'خطای بانک صادرکننده', code: '91', message: 'خطا در ارتباط با بانک صادرکننده کارت' },
]

/** The shop's frontend (where the gateway page and the callback page live). */
export function frontendOrigin() {
  return (process.env.FRONTEND_ORIGIN ?? 'http://localhost:5173').split(',')[0].trim().replace(/\/+$/, '')
}
