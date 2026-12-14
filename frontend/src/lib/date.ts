const JALALI_LOCALE = 'fa-IR-u-ca-persian-nu-latn'
const GREGORIAN_LOCALE = 'en-US-u-ca-gregory'

function toDate(value: string | number | Date | null | undefined) {
  if (value === null || value === undefined || value === '') return null
  const date = value instanceof Date ? value : new Date(value)
  return Number.isNaN(date.getTime()) ? null : date
}

/** Full Jalali date: weekday first, then the numeric date, e.g. «شنبه، ۲۱ آذر ۱۴۰۵». */
export function formatJalaliLong(value: Date = new Date()) {
  const parts = new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).formatToParts(value)
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? ''
  return `${get('weekday')}، ${get('day')} ${get('month')} ${get('year')}`
}

/** Time only, e.g. «۲۰:۵۰». */
export function formatJalaliTime(value: string | number | Date | null | undefined) {
  const date = toDate(value)
  if (!date) return ''
  return new Intl.DateTimeFormat('fa-IR', { hour: '2-digit', minute: '2-digit', hour12: false }).format(date)
}

/** Full Gregorian date, e.g. «Saturday, December 12, 2026». */
export function formatGregorianLong(value: Date = new Date()) {
  return new Intl.DateTimeFormat(GREGORIAN_LOCALE, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(value)
}

/** Short Jalali date for tables, e.g. «۱۴۰۵/۰۹/۲۱». */
export function formatJalaliDate(value: string | number | Date | null | undefined) {
  const date = toDate(value)
  if (!date) return '—'
  return new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date)
}

/** Jalali date and time for tables. */
export function formatJalaliDateTime(value: string | number | Date | null | undefined) {
  const date = toDate(value)
  if (!date) return '—'
  const day = formatJalaliDate(date)
  const time = new Intl.DateTimeFormat('fa-IR', { hour: '2-digit', minute: '2-digit', hour12: false }).format(date)
  return `${day} - ${time}`
}

const ISO_DATETIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/

/** Export safety net: turns raw ISO timestamps / days into Jalali text, leaves everything else untouched. */
export function toJalaliExportText(value: unknown): string {
  if (value === null || value === undefined) return ''
  if (value instanceof Date) return formatJalaliDateTime(value)
  const text = String(value)
  if (ISO_DATETIME.test(text)) return formatJalaliDateTime(text)
  if (ISO_DAY.test(text)) return formatJalaliDate(`${text}T12:00:00`)
  return text
}

/** Today as a Jalali stamp for file names, e.g. «1405-09-22». */
export function jalaliFileStamp(value: Date = new Date()) {
  const parts = new Intl.DateTimeFormat(JALALI_LOCALE, { year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(value)
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? ''
  return `${get('year')}-${get('month')}-${get('day')}`
}

/** Current Jalali year and month as numbers (Iranian bank cards print their expiry in the Jalali calendar). */
export function jalaliYearMonth(date: Date = new Date()) {
  const parts = new Intl.DateTimeFormat(JALALI_LOCALE, { year: 'numeric', month: 'numeric' }).formatToParts(date)
  const value = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0)
  return { year: value('year'), month: value('month') }
}

export { JALALI_LOCALE }
