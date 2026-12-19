import { useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { BarChart3, CheckCircle2, Clock, Scale, Truck, XCircle } from 'lucide-react'
import { portalApi } from '@/api/services'
import { DataTable, type Column } from '@/components/table/DataTable'
import { DateTimeCell } from '@/components/ui/DateTimeCell'
import { PageHeader } from '@/components/ui/PageHeader'
import { queryKeys } from '@/hooks/queries'
import { formatJalaliDateTime } from '@/lib/date'
import { formatKg, formatNumber } from '@/lib/format'
import { CategoryBarChart, DailyBarChart, Kpi, RangeTabs, ReportBody, useReportRange } from '@/pages/reports/shared'
import type { PortalDriverReport } from '@/types'

type Row = PortalDriverReport['items'][number]

const columns: Column<Row>[] = [
  { key: 'name', header: 'راننده', primary: true, cell: (r) => <span className="font-bold text-fg">{r.name}</span> },
  { key: 'plate', header: 'پلاک', cell: (r) => <span dir="ltr" className="font-bold tabular-nums">{r.plate}</span> },
  { key: 'vehicleType', header: 'نوع خودرو', value: (r) => r.vehicleType ?? '—' },
  { key: 'trips', header: 'تعداد حمل بار', cell: (r) => <span className="font-bold text-fg">{formatNumber(r.trips)}</span> },
  { key: 'weightKg', header: 'وزن حمل‌شده', cell: (r) => formatKg(r.weightKg) },
  { key: 'completed', header: 'تکمیل‌شده', cell: (r) => formatNumber(r.completed) },
  { key: 'active', header: 'در جریان', cell: (r) => formatNumber(r.active) },
  { key: 'approved', header: 'تایید شده', cell: (r) => formatNumber(r.approved) },
  { key: 'rejected', header: 'رد شده', cell: (r) => formatNumber(r.rejected) },
  { key: 'pending', header: 'در انتظار', cell: (r) => formatNumber(r.pending) },
  {
    key: 'lastAt',
    header: 'آخرین حمل',
    value: (r) => (r.lastAt ? formatJalaliDateTime(r.lastAt) : '—'),
    sortValue: (r) => (r.lastAt ? new Date(r.lastAt).getTime() : 0),
    cell: (r) => (r.lastAt ? <DateTimeCell value={r.lastAt} /> : <span className="text-muted">—</span>),
  },
]

export default function PortalDriverReportsPage() {
  const navigate = useNavigate()
  const { days, setDays, range } = useReportRange()
  const query = useQuery({
    queryKey: [...queryKeys.portal, 'driver-reports', range],
    queryFn: () => portalApi.driverReports(range),
  })
  const dailyChart = useMemo(
    () =>
      (query.data?.daily ?? []).map((d) => ({
        day: d.day,
        value: d.approved,
        headline: `${formatNumber(d.approved)} حمل تاییدشده`,
        lines: [`معرفی: ${formatNumber(d.trips)}`, `رد شده: ${formatNumber(d.rejected)}`, `در انتظار: ${formatNumber(d.pending)}`],
      })),
    [query.data],
  )
  const rankingChart = useMemo(
    () =>
      (query.data?.ranking ?? []).map((d) => ({
        label: d.name,
        value: d.trips,
        headline: `${formatNumber(d.trips)} سفر · ${formatKg(d.weightKg)}`,
      })),
    [query.data],
  )
  const statusChart = useMemo(
    () =>
      query.data
        ? [
            { label: 'تایید شده', value: query.data.totals.approved, headline: `${formatNumber(query.data.totals.approved)} مورد` },
            { label: 'رد شده', value: query.data.totals.rejected, headline: `${formatNumber(query.data.totals.rejected)} مورد` },
            { label: 'در انتظار', value: query.data.totals.pending, headline: `${formatNumber(query.data.totals.pending)} مورد` },
          ]
        : [],
    [query.data],
  )
  const vehicleChart = useMemo(
    () =>
      (query.data?.byVehicleType ?? []).map((v) => ({
        label: v.type,
        value: v.trips,
        headline: `${formatNumber(v.trips)} سفر · ${formatNumber(v.drivers)} راننده`,
      })),
    [query.data],
  )

  return (
    <>
      <PageHeader icon={BarChart3} title="گزارشات رانندگان" description="عملکرد رانندگان شما به صورت آماری و نموداری؛ تعداد سفر، وزن حمل‌شده و نتیجه بررسی" />
      <RangeTabs days={days} onChange={setDays} />
      <ReportBody query={query}>
        {(data) => (
          <>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <Kpi icon={Truck} label="رانندگان" value={formatNumber(data.totals.drivers)} />
              <Kpi icon={BarChart3} label="تعداد حمل بار" value={formatNumber(data.totals.trips)} tone="success" />
              <Kpi
                icon={Truck}
                label="بیشترین سفر"
                value={data.totals.topDriverName ? `${data.totals.topDriverName} · ${formatNumber(data.totals.topDriverTrips)}` : '—'}
              />
              <Kpi icon={Clock} label="میانگین سفر هر راننده" value={formatNumber(Math.round(data.totals.avgTrips * 10) / 10)} />
              <Kpi icon={CheckCircle2} label="تایید شده" value={formatNumber(data.totals.approved)} tone="success" />
              <Kpi icon={XCircle} label="رد شده" value={formatNumber(data.totals.rejected)} tone="danger" />
              <Kpi icon={Clock} label="در انتظار بررسی" value={formatNumber(data.totals.pending)} tone="warning" />
              <Kpi icon={Scale} label="وزن حمل‌شده" value={formatKg(data.totals.weightKg)} tone="warning" />
            </div>

            <DailyBarChart title="حمل بار روزانه" description="تعداد حمل تاییدشده در هر روز" data={dailyChart} icon={Truck} emptyTitle="حمل باری در این بازه نیست" />

            <div className="grid gap-5 xl:grid-cols-2">
              <CategoryBarChart title="بیشترین سفر" description="رتبه‌بندی رانندگان بر اساس تعداد حمل بار" data={rankingChart} icon={Truck} emptyTitle="حمل باری در این بازه نیست" />
              <CategoryBarChart title="نتیجه بررسی رانندگان" description="تعداد معرفی در بازه انتخابی" data={statusChart} icon={BarChart3} />
            </div>

            <CategoryBarChart title="حمل بار بر اساس نوع خودرو" description="تعداد سفر تاییدشده" data={vehicleChart} icon={Truck} emptyTitle="حمل باری در این بازه نیست" />

            <div className="grid gap-3 sm:grid-cols-2">
              <Kpi icon={CheckCircle2} label="حمل تکمیل‌شده" value={formatNumber(data.totals.completed)} tone="success" />
              <Kpi icon={Clock} label="حمل در جریان" value={formatNumber(data.totals.active)} />
            </div>

            <DataTable<Row>
              title="عملکرد رانندگان"
              columns={columns}
              data={data.items}
              rowKey={(r) => r.id ?? `${r.plate}-${r.phone}`}
              searchPlaceholder="نام، پلاک یا نوع خودرو..."
              emptyIcon={Truck}
              emptyTitle="راننده‌ای ثبت نشده"
              emptyDescription="پس از افزودن راننده و حمل بار، آمار اینجا نمایش داده می‌شود."
              onRowClick={(r) => r.id && navigate(`/portal/drivers/${r.id}/history`)}
            />
          </>
        )}
      </ReportBody>
    </>
  )
}
