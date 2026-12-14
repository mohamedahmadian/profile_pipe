import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { BarChart3, ClipboardCheck, Scale, ShoppingCart, TrendingDown, TrendingUp, Truck, Wallet } from 'lucide-react'
import { salesApi } from '@/api/services'
import { OrderStatusBadge } from '@/components/orders/OrderStepper'
import { Card, CardHeader } from '@/components/ui/Card'
import { EmptyState } from '@/components/ui/Feedback'
import { PageHeader } from '@/components/ui/PageHeader'
import { queryKeys } from '@/hooks/queries'
import { formatKg, formatNumber, formatRial } from '@/lib/format'
import { DailyBarChart, Kpi, RangeTabs, ReportBody, useReportRange } from './shared'

export default function SalesReportsPage() {
  const { days, setDays, range } = useReportRange()
  const summary = useQuery({ queryKey: [...queryKeys.queues, 'summary', range], queryFn: () => salesApi.summary(range) })
  const queues = useQuery({ queryKey: queryKeys.queues, queryFn: salesApi.queues, refetchInterval: 60_000 })

  const chartData = useMemo(
    () =>
      (summary.data?.daily ?? []).map((d) => ({
        day: d.day,
        value: Math.round(d.amount / 1_000_000),
        headline: formatRial(d.amount),
        lines: [`${formatNumber(d.orders)} سفارش · ${formatKg(d.weight)}`],
      })),
    [summary.data],
  )

  return (
    <>
      <PageHeader icon={BarChart3} title="گزارش فروش" description="خلاصه فروش، مشتریان برتر، وضعیت سفارش‌ها و صف‌های کاری" />

      {queues.data && (
        <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-5">
          {[
            { to: '/payments', label: 'پرداخت منتظر تایید', value: queues.data.pendingPayments, icon: Wallet },
            { to: '/order-drivers', label: 'راننده منتظر تایید', value: queues.data.pendingDrivers, icon: Truck },
            { to: '/scale', label: 'در حال بارگیری', value: queues.data.loading, icon: Scale },
            { to: '/orders', label: 'منتظر تسویه', value: queues.data.awaitingSettlement, icon: ShoppingCart },
            { to: '/orders', label: 'مجوز خروج صادر شده', value: queues.data.exitAllowed, icon: ClipboardCheck },
          ].map((q) => (
            <Link key={q.label} to={q.to} className="flex items-center gap-3 rounded-2xl border border-line bg-surface p-3.5 shadow-card transition hover:border-primary/50">
              <q.icon className="size-5 shrink-0 text-primary" aria-hidden />
              <div className="min-w-0">
                <p className="text-xl font-extrabold leading-none text-fg">{formatNumber(q.value)}</p>
                <p className="mt-1 truncate text-[11px] text-muted">{q.label}</p>
              </div>
            </Link>
          ))}
        </div>
      )}

      <RangeTabs days={days} onChange={setDays} />

      <ReportBody query={summary}>
        {(data) => (
          <>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Kpi icon={ShoppingCart} label="تعداد سفارش" value={formatNumber(data.totals.orders)} />
              <Kpi icon={Wallet} label="جمع مبلغ فروش" value={formatRial(Math.round(data.totals.amount))} tone="success" />
              <Kpi icon={Scale} label="جمع وزن" value={formatKg(data.totals.weightKg)} tone="warning" />
              <Kpi icon={TrendingUp} label="بستانکاری مشتریان" value={formatRial(Math.round(data.receivables.customerCredit))} />
            </div>
            <Card className="flex items-center gap-3.5 p-4">
              <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-danger-soft text-danger-fg">
                <TrendingDown className="size-5" aria-hidden />
              </span>
              <div>
                <p className="text-xs text-muted">بدهی مشتریان (مطالبات)</p>
                <p className="text-lg font-extrabold text-fg">{formatRial(Math.round(data.receivables.customerDebt))}</p>
              </div>
            </Card>

            <DailyBarChart title="فروش روزانه" description="مبلغ به میلیون ریال" data={chartData} />

            <div className="grid gap-5 lg:grid-cols-2">
              <Card>
                <CardHeader title="مشتریان برتر" />
                {data.topCustomers.length === 0 ? (
                  <EmptyState icon={ShoppingCart} title="داده‌ای نیست" />
                ) : (
                  <ol className="divide-y divide-line">
                    {data.topCustomers.map((c, i) => (
                      <li key={c.id} className="flex items-center gap-3 px-4 py-3 sm:px-5">
                        <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary-soft text-xs font-bold text-primary">{formatNumber(i + 1)}</span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-bold text-fg">{c.name}</p>
                          <p className="text-xs text-muted">{formatNumber(c.orders)} سفارش · {formatKg(c.weight)}</p>
                        </div>
                        <span className="shrink-0 text-sm font-bold text-fg">{formatRial(Math.round(c.amount))}</span>
                      </li>
                    ))}
                  </ol>
                )}
              </Card>
              <Card>
                <CardHeader title="سفارش‌ها بر اساس وضعیت" />
                {data.byStatus.length === 0 ? (
                  <EmptyState icon={ShoppingCart} title="داده‌ای نیست" />
                ) : (
                  <ul className="divide-y divide-line">
                    {data.byStatus.map((s) => (
                      <li key={s.status} className="flex items-center justify-between px-4 py-3 sm:px-5">
                        <OrderStatusBadge status={s.status} />
                        <span className="text-sm font-extrabold text-fg">{formatNumber(s.count)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            </div>
          </>
        )}
      </ReportBody>
    </>
  )
}
