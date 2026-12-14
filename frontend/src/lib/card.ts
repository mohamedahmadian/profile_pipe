import { toLatinDigits } from './format'

/** Card number typed by the user (Persian digits, spaces, dashes) -> plain digits. */
export const cardDigits = (text: string) => toLatinDigits(text).replace(/\D/g, '')

/** "6037991234567890" -> "6037 9912 3456 7890" (while typing: groups of four). */
export const formatCardNumber = (text: string) => cardDigits(text).slice(0, 16).replace(/(\d{4})(?=\d)/g, '$1 ')

/** Luhn checksum; mirrors `backend/src/gateway/card.ts`. */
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

/** "603799******1234" -> "6037 99** **** 1234". */
export const formatMaskedCard = (masked: string | null | undefined) =>
  masked && masked.length === 16 ? `${masked.slice(0, 4)} ${masked.slice(4, 6)}** **** ${masked.slice(12)}` : (masked ?? '—')

/** Latin digits -> Persian digits (for timers and other computed text). */
export const faDigits = (text: string | number) => String(text).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)])

/** 125 -> "۰۲:۰۵". */
export const formatCountdown = (totalSeconds: number) => {
  const s = Math.max(0, Math.floor(totalSeconds))
  return faDigits(`${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`)
}
