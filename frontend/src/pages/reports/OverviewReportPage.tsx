import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ClipboardCheck, PieChart, Scale, ShoppingCart, Truck, Wallet } from 'lucide-react'
import { reportsApi } from '@/api/services'
import { Card, CardHeader } from '@/components/ui/Card'
import { PageHeader } from '@/components/ui/PageHeader'
import { queryKeys } from '@/hooks/queries'
import { formatKg, formatNumber, formatRial } from '@/lib/format'
import { RangeTabs, ReportBody, useReportRange } from './shared'

function Stat({ label, value, tone }: { label: string; value: string; tone?: 'danger' | 'success' }) {
  return (
    <div className="flex items-center justify-between gap-3 px-4 py-3 sm:px-5">
      <span className="text-sm text-muted">{label}</span>
      <span className={tone === 'danger' ? 'text-sm font-extrabold text-danger-fg' : tone === 'success' ? 'text-sm font-extrabold text-success-fg' : 'text-sm font-extrabold text-fg'}>{value}</span>
    </div>
  )
}

function UnitCard({ title, description, to, children }: { title: string; description: string; to: string; children: ReactNode }) {
  return (
    <Card>
      <CardHeader title={title} description={description} action={<Link to={to} className="text-[13px] font-medium text-primary hover:underline">مشاهده</Link>} />
      <div className="divide-y divide-line">{children}</div>
    </Card>
  )
}

export default function OverviewReportPage() {
  const { days, setDays, range } = useReportRange()
  const query = useQuery({ queryKey: [...queryKeys.reports, 'overview', range], queryFn: () => reportsApi.overview(range), refetchInterval: 60_000 })

  return (
    <>
      <PageHeader icon={PieChart} title="نمای کلی واحدها" description="شاخص‌های هر واحد در بازه انتخابی و کارهای منتظر هر واحد" />
      <RangeTabs days={days} onChange={setDays} />
      <ReportBody query={query}>
        {(data) => (
          <>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
              {[
                { to: '/payments', label: 'پرداخت منتظر تایید', value: data.queues.pendingPayments, icon: Wallet },
                { to: '/order-drivers', label: 'راننده منتظر تایید', value: data.queues.pendingDrivers, icon: Truck },
                { to: '/scale', label: 'در حال بارگیری', value: data.queues.loading, icon: Scale },
                { to: '/orders', label: 'منتظر تسویه', value: data.queues.awaitingSettlement, icon: ShoppingCart },
                { to: '/orders', label: 'مجوز خروج صادر شده', value: data.queues.exitAllowed, icon: ClipboardCheck },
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

            <div className="grid gap-5 lg:grid-cols-2">
              <UnitCard title="واحد فروش" description="سفارش‌های غیرلغوشده" to="/sales-reports">
                <Stat label="تعداد سفارش" value={formatNumber(data.sales.orders)} />
                <Stat label="جمع مبلغ فروش" value={formatRial(Math.round(data.sales.amount))} tone="success" />
                <Stat label="جمع وزن" value={formatKg(data.sales.weightKg)} />
              </UnitCard>
              <UnitCard title="واحد مالی" description="پرداخت‌ها و مانده حساب مشتریان" to="/reports/payments">
                <Stat label="پرداخت تایید شده" value={`${formatRial(Math.round(data.finance.approvedAmount))} (${formatNumber(data.finance.approvedCount)})`} tone="success" />
                <Stat label="پرداخت در انتظار تایید" value={`${formatRial(Math.round(data.finance.pendingAmount))} (${formatNumber(data.finance.pendingCount)})`} />
                <Stat label="بدهی مشتریان" value={formatRial(Math.round(data.finance.customerDebt))} tone="danger" />
                <Stat label="بستانکاری مشتریان" value={formatRial(Math.round(data.finance.customerCredit))} tone="success" />
              </UnitCard>
              <UnitCard title="واحد رانندگان" description="رانندگان معرفی‌شده" to="/reports/drivers">
                <Stat label="کل رانندگان معرفی‌شده" value={formatNumber(data.drivers.total)} />
                <Stat label="تایید شده" value={formatNumber(data.drivers.approved)} tone="success" />
                <Stat label="رد شده" value={formatNumber(data.drivers.rejected)} tone="danger" />
                <Stat label="در انتظار بررسی" value={formatNumber(data.drivers.pending)} />
              </UnitCard>
              <UnitCard title="واحد باسکول" description="توزین‌های ثبت‌شده" to="/reports/weighing-daily">
                <Stat label="تعداد توزین" value={formatNumber(data.weighbridge.weighings)} />
                <Stat label="تعداد سفارش" value={formatNumber(data.weighbridge.orders)} />
                <Stat label="جمع وزن" value={formatKg(data.weighbridge.weightKg)} />
              </UnitCard>
            </div>
          </>
        )}
      </ReportBody>
    </>
  )
}
