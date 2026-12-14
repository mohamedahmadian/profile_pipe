/**
 * Jalali (Persian) calendar helpers for the date picker. Everything is derived from the browser's `Intl` persian
 * calendar, so the picker always agrees with the dates shown in tables (`lib/date.ts`).
 *
 * Dates travel through the app as ISO day strings (`YYYY-MM-DD`, Gregorian) and are only shown as Jalali.
 */

export interface JalaliDate {
  year: number
  month: number // 1-12
  day: number // 1-31
}

export const JALALI_MONTHS = ['فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور', 'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند'] as const

/** Weekday headers, Saturday first. */
export const JALALI_WEEKDAYS = ['ش', 'ی', 'د', 'س', 'چ', 'پ', 'ج'] as const

const formatter = new Intl.DateTimeFormat('fa-IR-u-ca-persian-nu-latn', { year: 'numeric', month: 'numeric', day: 'numeric' })
const DAY_MS = 86_400_000

/** A date at local noon, so shifting by whole days never crosses a day boundary. */
const noon = (year: number, month: number, day: number) => new Date(year, month, day, 12)

export function toJalali(date: Date): JalaliDate {
  const parts = formatter.formatToParts(date)
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0)
  return { year: get('year'), month: get('month'), day: get('day') }
}

/** Gregorian `Date` (local noon) of the first day of a Jalali month. */
function firstOfMonth(year: number, month: number): Date {
  // Start near the answer (Nowruz of that year plus whole months), then walk day by day into the month.
  const guess = noon(year + 621, 2, 21)
  guess.setDate(guess.getDate() + Math.round((month - 1) * 30.4))
  const target = year * 100 + month
  for (let i = 0; i < 90; i++) {
    const j = toJalali(guess)
    const current = j.year * 100 + j.month
    if (current === target) {
      guess.setDate(guess.getDate() - (j.day - 1))
      return guess
    }
    guess.setDate(guess.getDate() + (current < target ? 1 : -1))
  }
  return guess
}

export function jalaliMonthLength(year: number, month: number) {
  const nextYear = month === 12 ? year + 1 : year
  const nextMonth = month === 12 ? 1 : month + 1
  return Math.round((firstOfMonth(nextYear, nextMonth).getTime() - firstOfMonth(year, month).getTime()) / DAY_MS)
}

/** Every day of a Jalali month with its Gregorian ISO day, computed once per month (used by the calendar grid). */
export function jalaliMonthDays(year: number, month: number): { day: number; iso: string }[] {
  const first = firstOfMonth(year, month)
  return Array.from({ length: jalaliMonthLength(year, month) }, (_, i) => {
    const date = new Date(first)
    date.setDate(first.getDate() + i)
    return { day: i + 1, iso: toIsoDay(date) }
  })
}

/** Gregorian `Date` (local noon) of a Jalali date. Days past the end of the month are clamped to its last day. */
export function fromJalali(year: number, month: number, day: number): Date {
  const first = firstOfMonth(year, month)
  first.setDate(first.getDate() + Math.min(day, jalaliMonthLength(year, month)) - 1)
  return first
}

/** 0 = Saturday ... 6 = Friday, the weekday of the first day of a Jalali month. */
export function jalaliFirstWeekday(year: number, month: number) {
  return (firstOfMonth(year, month).getDay() + 1) % 7
}

const pad = (n: number) => String(n).padStart(2, '0')

/** Local calendar day as `YYYY-MM-DD`. */
export function toIsoDay(date: Date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/** `YYYY-MM-DD` -> `Date` at local noon; null when empty or invalid. */
export function parseIsoDay(value: string | null | undefined): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value ?? '')
  if (!match) return null
  const date = noon(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
  return Number.isNaN(date.getTime()) ? null : date
}

/** Today as `YYYY-MM-DD`, optionally shifted by whole days (negative = past). */
export function isoDayFromToday(offsetDays = 0) {
  const date = noon(new Date().getFullYear(), new Date().getMonth(), new Date().getDate())
  date.setDate(date.getDate() + offsetDays)
  return toIsoDay(date)
}

/** `YYYY-MM-DD` -> «۱۴۰۵/۰۹/۲۲» (empty string when invalid). */
export function formatJalaliIsoDay(value: string | null | undefined) {
  const date = parseIsoDay(value)
  if (!date) return ''
  const j = toJalali(date)
  return `${j.year}/${pad(j.month)}/${pad(j.day)}`.replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)])
}

/** Start (00:00:00.000) of an ISO day in local time, as an ISO timestamp for the API. */
export const startOfIsoDay = (value: string) => new Date(`${value}T00:00:00.000`).toISOString()

/** End (23:59:59.999) of an ISO day in local time, as an ISO timestamp for the API. */
export const endOfIsoDay = (value: string) => new Date(`${value}T23:59:59.999`).toISOString()
