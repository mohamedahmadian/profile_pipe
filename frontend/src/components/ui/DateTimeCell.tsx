import { formatJalaliDate, formatJalaliTime } from '@/lib/date'

/**
 * Date + time for table cells. Rendered right-to-left with the time on the
 * right and the date on the left, e.g. «۲۰:۵۰  ۱۴۰۵/۰۹/۲۱».
 */
export function DateTimeCell({ value }: { value: string | number | Date | null | undefined }) {
  const date = formatJalaliDate(value)
  if (date === '—') return <span className="text-muted">—</span>
  return (
    <span dir="rtl" className="inline-flex items-center gap-2.5 whitespace-nowrap">
      <span className="text-xs text-muted">{formatJalaliTime(value)}</span>
      <span>{date}</span>
    </span>
  )
}
