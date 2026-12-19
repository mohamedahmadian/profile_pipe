import { integerToWords } from '@/lib/numberWords'

/** Amount in Persian words with the rial unit, e.g. 1400 -> «هزار و چهارصد ریال». */
export function rialWords(amount: number | null | undefined): string {
  if (amount === null || amount === undefined || !Number.isFinite(amount)) return ''
  const words = integerToWords(String(Math.round(Math.abs(amount))))
  return words ? `${words} ریال` : ''
}
