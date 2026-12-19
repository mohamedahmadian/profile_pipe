import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { LineChart as LineChartIcon, Table2 } from 'lucide-react'
import { pricesApi, portalApi } from '@/api/services'
import { ErrorState } from '@/components/ui/ErrorState'
import { EmptyState, Skeleton } from '@/components/ui/Feedback'
import { Modal } from '@/components/ui/Modal'
import { PriceSourceBadge } from '@/pages/catalog/PriceSourceBadge'
import { formatJalaliDate, formatJalaliDateTime } from '@/lib/date'
import { formatNumber, formatRial } from '@/lib/format'
import { cn } from '@/lib/utils'

const VIEWS = [
  { key: 'chart', label: 'نمودار', icon: LineChartIcon },
  { key: 'table', label: 'جدول', icon: Table2 },
] as const
type View = (typeof VIEWS)[number]['key']

const RANGES = [
  { days: 7, label: 'هفته' },
  { days: 30, label: 'ماه' },
  { days: 90, label: '۳ ماه' },
  { days: 365, label: 'سال' },
]

/** Round step (1/2/5 × 10^n) so axis ticks stay on readable prices. */
function niceStep(rough: number): number {
  const safe = Math.max(rough, 1)
  const mag = 10 ** Math.floor(Math.log10(safe))
  const residual = safe / mag
  const nice = residual <= 1 ? 1 : residual <= 2 ? 2 : residual <= 5 ? 5 : 10
  return nice * mag
}

/** Domain and ticks from the real min/max so labels match the plotted prices (e.g. ۱۰٬۰۰۰٬۰۰۰). */
function priceAxis(prices: number[]): { domain: [number, number]; ticks: number[] } {
  const min = Math.min(...prices)
  const max = Math.max(...prices)
  const span = max - min
  const pad = span === 0 ? Math.max(Math.round(Math.abs(min) * 0.08), 1) : span * 0.08
  const rawMin = Math.max(0, min - pad)
  const rawMax = max + pad
  const step = niceStep((rawMax - rawMin) / 4)
  let domainMin = Math.floor(rawMin / step) * step
  let domainMax = Math.ceil(rawMax / step) * step
  if (domainMin === min && min > 0) domainMin = Math.max(0, min - step)
  if (domainMax === max) domainMax = max + step
  if (domainMax <= domainMin) domainMax = domainMin + step
  const ticks: number[] = []
  for (let v = domainMin; v <= domainMax + step / 2; v += step) ticks.push(Math.round(v))
  return { domain: [domainMin, domainMax], ticks }
}

interface Props {
  open: boolean
  onClose: () => void
  product: { id: string; name: string } | null
  /** Buyers use the portal endpoint, staff the price endpoint. */
  mode: 'staff' | 'buyer'
}

export function PriceHistoryModal({ open, onClose, product, mode }: Props) {
  const [days, setDays] = useState(30)
  const [view, setView] = useState<View>('chart')
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['price-history', mode, product?.id, days],
    queryFn: () => (mode === 'buyer' ? portalApi.history(product!.id, { days }) : pricesApi.history(product!.id, { days })),
    enabled: open && Boolean(product),
  })

  const points = useMemo(() => {
    if (!data || data.points.length === 0) return []
    const mapped = data.points.map((p) => ({ t: new Date(p.at).getTime(), price: p.pricePerKg }))
    const last = mapped[mapped.length - 1]
    const end = new Date(data.to).getTime()
    // Extend the last known price to "now" so the line reads as the current price.
    return last.t < end ? [...mapped, { t: end, price: last.price }] : mapped
  }, [data])

  const stats = useMemo(() => {
    if (points.length === 0) return null
    const prices = points.map((p) => p.price)
    const first = prices[0]
    const last = prices[prices.length - 1]
    return { last, min: Math.min(...prices), max: Math.max(...prices), change: first ? ((last - first) / first) * 100 : 0 }
  }, [points])

  const axis = useMemo(() => (stats ? priceAxis(points.map((p) => p.price)) : null), [points, stats])

  // Numeric history: newest first, each row compared with the price before it.
  const rows = useMemo(() => {
    if (!data) return []
    const changes = data.points.filter((p) => p.kind !== 'end')
    return changes
      .map((p, i) => {
        const prev = i > 0 ? changes[i - 1].pricePerKg : null
        const diff = prev === null ? null : p.pricePerKg - prev
        return { ...p, diff, percent: prev && diff !== null ? (diff / prev) * 100 : null }
      })
      .reverse()
  }, [data])

  return (
    <Modal open={open} onClose={onClose} title={product ? `روند قیمت ${product.name}` : 'روند قیمت'} description="قیمت هر کیلوگرم (ریال)" size="lg" icon={<LineChartIcon className="size-5" />}>
      <div className="space-y-4">
        <div className="flex gap-2" role="tablist" aria-label="نوع نمایش">
          {VIEWS.map((v) => (
            <button
              key={v.key}
              type="button"
              role="tab"
              aria-selected={view === v.key}
              onClick={() => setView(v.key)}
              className={cn(
                'flex flex-1 items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-[13px] font-medium transition',
                view === v.key ? 'border-primary bg-primary-soft text-primary' : 'border-line bg-surface text-muted hover:text-fg',
              )}
            >
              <v.icon className="size-4" />
              {v.label}
            </button>
          ))}
        </div>

        <div className="flex gap-2" role="tablist" aria-label="بازه زمانی">
          {RANGES.map((r) => (
            <button
              key={r.days}
              type="button"
              role="tab"
              aria-selected={days === r.days}
              onClick={() => setDays(r.days)}
              className={cn(
                'flex-1 rounded-xl border px-3 py-2 text-[13px] font-medium transition sm:flex-none',
                days === r.days ? 'border-primary bg-primary text-primary-fg' : 'border-line bg-surface text-muted hover:text-fg',
              )}
            >
              {r.label}
            </button>
          ))}
        </div>

        {isLoading ? (
          <Skeleton className="h-64 rounded-2xl" />
        ) : error ? (
          <ErrorState error={error} onRetry={() => void refetch()} />
        ) : points.length === 0 || !stats || !axis ? (
          <EmptyState icon={LineChartIcon} title="قیمتی ثبت نشده" description="برای این بازه سابقه قیمت وجود ندارد." />
        ) : (
          <>
            <dl className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl bg-surface-2 px-2 py-2.5">
                <dt className="text-[11px] text-muted">آخرین قیمت</dt>
                <dd className="text-sm font-extrabold text-fg">{formatNumber(stats.last)}</dd>
              </div>
              <div className="rounded-xl bg-surface-2 px-2 py-2.5">
                <dt className="text-[11px] text-muted">کمترین / بیشترین</dt>
                <dd className="text-[13px] font-bold text-fg">
                  {formatNumber(stats.min)} / {formatNumber(stats.max)}
                </dd>
              </div>
              <div className="rounded-xl bg-surface-2 px-2 py-2.5">
                <dt className="text-[11px] text-muted">تغییر در بازه</dt>
                <dd dir="ltr" className={cn('text-sm font-extrabold', stats.change > 0 ? 'text-danger' : stats.change < 0 ? 'text-success' : 'text-fg')}>
                  {stats.change > 0 ? '+' : ''}
                  {stats.change.toLocaleString('fa-IR', { maximumFractionDigits: 1 })}٪
                </dd>
              </div>
            </dl>
            {view === 'table' ? (
              <div className="max-h-72 overflow-auto rounded-xl border border-line">
                <table className="w-full text-[13px]">
                  <thead className="sticky top-0 bg-surface-2 text-muted">
                    <tr>
                      <th className="px-3 py-2 text-start font-medium">تاریخ</th>
                      <th className="px-3 py-2 text-start font-medium">قیمت هر کیلو</th>
                      <th className="px-3 py-2 text-start font-medium">تغییر</th>
                      {mode === 'staff' && <th className="px-3 py-2 text-start font-medium">نوع قیمت</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {rows.map((r) => (
                      <tr key={`${r.at}-${r.kind}`}>
                        <td className="whitespace-nowrap px-3 py-2 text-fg">
                          {r.kind === 'start' ? (
                            <>
                              {formatJalaliDate(r.at)} <span className="text-[11px] text-muted">(ابتدای بازه)</span>
                            </>
                          ) : (
                            formatJalaliDateTime(r.at)
                          )}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2 font-bold text-fg">{formatRial(r.pricePerKg)}</td>
                        <td dir="ltr" className={cn('whitespace-nowrap px-3 py-2 text-end', r.diff && r.diff > 0 ? 'text-danger' : r.diff && r.diff < 0 ? 'text-success' : 'text-muted')}>
                          {r.diff === null ? (
                            '—'
                          ) : (
                            <>
                              {r.diff > 0 ? '+' : ''}
                              {r.diff.toLocaleString('fa-IR')}
                              {r.percent !== null && ` (${r.percent.toLocaleString('fa-IR', { maximumFractionDigits: 1 })}٪)`}
                            </>
                          )}
                        </td>
                        {mode === 'staff' && (
                          <td className="px-3 py-2">
                            <PriceSourceBadge source={r.source} />
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
            <div dir="ltr" className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={points} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="priceFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--primary)" stopOpacity={0.35} />
                      <stop offset="100%" stopColor="var(--primary)" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--line)" vertical={false} />
                  <XAxis
                    dataKey="t"
                    type="number"
                    scale="time"
                    domain={['dataMin', 'dataMax']}
                    tickFormatter={(t: number) => formatJalaliDate(t).slice(5)}
                    tick={{ fill: 'var(--muted)', fontSize: 11 }}
                    tickLine={false}
                    axisLine={false}
                    minTickGap={32}
                  />
                  <YAxis
                    domain={axis.domain}
                    ticks={axis.ticks}
                    allowDecimals={false}
                    tickFormatter={(v: number) => formatNumber(Math.round(v))}
                    tick={{ fill: 'var(--muted)', fontSize: 11 }}
                    tickLine={false}
                    axisLine={false}
                    width={80}
                  />
                  <Tooltip
                    cursor={{ stroke: 'var(--primary)', strokeDasharray: 4 }}
                    content={({ active, payload }) =>
                      active && payload?.length ? (
                        <div dir="rtl" className="rounded-xl border border-line bg-surface px-3 py-2 text-xs shadow-pop">
                          <p className="text-muted">{formatJalaliDate(payload[0].payload.t as number)}</p>
                          <p className="font-bold text-fg">{formatRial(payload[0].payload.price as number)}</p>
                        </div>
                      ) : null
                    }
                  />
                  <Area type="stepAfter" dataKey="price" stroke="var(--primary)" strokeWidth={2.5} fill="url(#priceFill)" dot={{ r: 3, fill: 'var(--primary)' }} activeDot={{ r: 5 }} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
            )}
          </>
        )}
      </div>
    </Modal>
  )
}
