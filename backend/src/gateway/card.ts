import { createHash } from 'node:crypto'
import { BANK_BINS } from './gateway.constants'

/** Luhn checksum, the validity check every Iranian bank card number passes. */
export function isValidCardNumber(pan: string) {
  if (!/^\d{16}$/.test(pan)) return false
  let sum = 0
  for (let i = 0; i < pan.length; i++) {
    let digit = Number(pan[pan.length - 1 - i])
    if (i % 2 === 1) {
      digit *= 2
      if (digit > 9) digit -= 9
    }
    sum += digit
  }
  return sum % 10 === 0
}

/** 6037991234567890 -> 603799******7890 (the format Zarinpal returns as `card_pan`). */
export const maskCardNumber = (pan: string) => `${pan.slice(0, 6)}******${pan.slice(-4)}`

export const hashCardNumber = (pan: string) => createHash('sha256').update(pan).digest('hex')

export const detectBank = (pan: string) => BANK_BINS[pan.slice(0, 6)] ?? null

/** Iranian cards print the expiry in the Jalali calendar (MM/YY), so it is compared with the Jalali date. */
export function jalaliYearMonth(date = new Date()) {
  const parts = new Intl.DateTimeFormat('fa-IR-u-ca-persian-nu-latn', { year: 'numeric', month: 'numeric' }).formatToParts(date)
  const value = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0)
  return { year: value('year'), month: value('month') }
}

/** `yy` is the two-digit Jalali year (e.g. 05 for 1405). A card is valid through the end of its expiry month. */
export function isCardExpired(month: number, yy: number, now = new Date()) {
  const current = jalaliYearMonth(now)
  const currentYy = current.year % 100
  return yy < currentYy || (yy === currentYy && month < current.month)
}
