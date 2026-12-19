import { useMemo, useState, type ReactNode } from 'react'
import type { UseQueryResult } from '@tanstack/react-query'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { BarChart3, type LucideIcon } from 'lucide-react'
import { Card, CardHeader } from '@/components/ui/Card'
import { ErrorState } from '@/components/ui/ErrorState'
import { EmptyState, PageSkeleton, Skeleton } from '@/components/ui/Feedback'
import { formatJalaliDate } from '@/lib/date'
import { formatNumber, formatRial } from '@/lib/format'
import { cn } from '@/lib/utils'

const RANGES = [
  { days: 7, label: '۷ روز' },
  { days: 30, label: '۳۰ روز' },
  { days: 90, label: '۹۰ روز' },
  { days: 365, label: 'یک سال' },
]

type Tone = 'primary' | 'success' | 'danger' | 'warning'

const TONES: Record<Tone, string> = {
  primary: 'bg-primary-soft text-primary',
  success: 'bg-success-soft text-success-fg',
  danger: 'bg-danger-soft text-danger-fg',
  warning: 'bg-warning-soft text-warning-fg',
}

export function Kpi({ icon: Icon, label, value, tone = 'primary' }: { icon: LucideIcon; label: string; value: string; tone?: Tone }) {
  return (
    <Card className="flex items-center gap-3.5 p-4">
      <span className={cn('flex size-11 shrink-0 items-center justify-center rounded-xl', TONES[tone])}>
        <Icon className="size-5" aria-hidden />
      </span>
      <div className="min-w-0">
        <p className="text-xs text-muted">{label}</p>
        <p className="text-base font-extrabold text-fg sm:text-lg">{value}</p>
      </div>
    </Card>
  )
}

/** Account balance: positive = the customer has credit (بستانکار), negative = the customer owes (بدهکار). */
export function BalanceCell({ value }: { value: number }) {
  if (Math.round(value) === 0) return <span className="text-muted">—</span>
  return (
    <span className={cn('font-bold', value > 0 ? 'text-success-fg' : 'text-danger-fg')}>
      {formatRial(Math.abs(Math.round(value)))} {value > 0 ? 'بستانکار' : 'بدهکار'}
    </span>
  )
}

/** Period state shared by the reports: `range` goes straight into the API query. */
export function useReportRange(initialDays = 30) {
  const [days, setDays] = useState(initialDays)
  const range = useMemo(() => {
    const to = new Date()
    const from = new Date(Date.now() - days * 86_400_000)
    return { from: from.toISOString(), to: to.toISOString() }
  }, [days])
  return { days, setDays, range }
}

export function RangeTabs({ days, onChange }: { days: number; onChange: (days: number) => void }) {
  return (
    <div className="mb-4 flex flex-wrap gap-2" role="tablist" aria-label="بازه زمانی">
      {RANGES.map((r) => (
        <button
          key={r.days}
          type="button"
          role="tab"
          aria-selected={days === r.days}
          onClick={() => onChange(r.days)}
          className={cn('rounded-full border px-3.5 py-1.5 text-[13px] font-medium transition', days === r.days ? 'border-primary bg-primary text-primary-fg' : 'border-line bg-surface text-muted hover:text-fg')}
        >
          {r.label}
        </button>
      ))}
    </div>
  )
}

/** Shows the skeleton / error state of a report query and renders `children(data)` once it is loaded. */
export function ReportBody<T>({ query, children }: { query: UseQueryResult<T>; children: (data: T) => ReactNode }) {
  return (
    <>
      {query.isLoading ? (
        <PageSkeleton />
      ) : query.error || !query.data ? (
        <ErrorState error={query.error} onRetry={() => void query.refetch()} />
      ) : (
        <div className="space-y-5">{children(query.data)}</div>
      )}
      {query.isFetching && !query.isLoading && <Skeleton className="fixed bottom-4 start-4 h-1.5 w-24 rounded-full" />}
    </>
  )
}

export interface DailyPoint {
  /** ISO day (YYYY-MM-DD). */
  day: string
  value: number
  /** Extra tooltip lines (already formatted). */
  lines?: string[]
  /** Tooltip headline (already formatted); defaults to `value`. */
  headline?: string
}

/** One bar per day. `value` is plotted as is, so pass it in the unit named by `description`. */
export function DailyBarChart({ title, description, data, icon = BarChart3, emptyTitle = 'داده‌ای در این بازه نیست' }: { title: string; description?: string; data: DailyPoint[]; icon?: LucideIcon; emptyTitle?: string }) {
  const chartData = useMemo(() => data.map((d) => ({ ...d, label: formatJalaliDate(d.day).slice(5) })), [data])
  return (
    <Card>
      <CardHeader title={title} description={description} />
      <div className="p-4">
        {chartData.length === 0 ? (
          <EmptyState icon={icon} title={emptyTitle} />
        ) : (
          <div dir="ltr" className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--line)" vertical={false} />
                <XAxis dataKey="label" tick={{ fill: 'var(--muted)', fontSize: 11 }} tickLine={false} axisLine={false} minTickGap={20} />
                <YAxis tick={{ fill: 'var(--muted)', fontSize: 11 }} tickLine={false} axisLine={false} width={56} tickFormatter={(v: number) => formatNumber(v)} />
                <Tooltip
                  cursor={{ fill: 'var(--primary-soft)' }}
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null
                    const point = payload[0].payload as DailyPoint
                    return (
                      <div dir="rtl" className="rounded-xl border border-line bg-surface px-3 py-2 text-xs shadow-pop">
                        <p className="text-muted">{formatJalaliDate(point.day)}</p>
                        <p className="font-bold text-fg">{point.headline ?? formatNumber(point.value)}</p>
                        {point.lines?.map((line) => (
                          <p key={line} className="text-muted">{line}</p>
                        ))}
                      </div>
                    )
                  }}
                />
                <Bar dataKey="value" fill="var(--primary)" radius={[6, 6, 0, 0]} maxBarSize={36} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </Card>
  )
}

export interface CategoryPoint {
  label: string
  value: number
  headline?: string
}

/** One bar per category (driver, status, vehicle type...). */
export function CategoryBarChart({
  title,
  description,
  data,
  icon = BarChart3,
  emptyTitle = 'داده‌ای در این بازه نیست',
}: {
  title: string
  description?: string
  data: CategoryPoint[]
  icon?: LucideIcon
  emptyTitle?: string
}) {
  return (
    <Card>
      <CardHeader title={title} description={description} />
      <div className="p-4">
        {data.length === 0 || data.every((d) => d.value === 0) ? (
          <EmptyState icon={icon} title={emptyTitle} />
        ) : (
          <div dir="ltr" className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--line)" vertical={false} />
                <XAxis dataKey="label" tick={{ fill: 'var(--muted)', fontSize: 11 }} tickLine={false} axisLine={false} interval={0} />
                <YAxis tick={{ fill: 'var(--muted)', fontSize: 11 }} tickLine={false} axisLine={false} width={56} tickFormatter={(v: number) => formatNumber(v)} />
                <Tooltip
                  cursor={{ fill: 'var(--primary-soft)' }}
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null
                    const point = payload[0].payload as CategoryPoint
                    return (
                      <div dir="rtl" className="rounded-xl border border-line bg-surface px-3 py-2 text-xs shadow-pop">
                        <p className="text-muted">{point.label}</p>
                        <p className="font-bold text-fg">{point.headline ?? formatNumber(point.value)}</p>
                      </div>
                    )
                  }}
                />
                <Bar dataKey="value" fill="var(--primary)" radius={[6, 6, 0, 0]} maxBarSize={36} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </Card>
  )
}
