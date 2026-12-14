import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { CheckCircle2, Clock, Truck, XCircle } from 'lucide-react'
import { reportsApi } from '@/api/services'
import { PageHeader } from '@/components/ui/PageHeader'
import { queryKeys } from '@/hooks/queries'
import { formatNumber } from '@/lib/format'
import { DailyBarChart, Kpi, RangeTabs, ReportBody, useReportRange } from './shared'

export default function DriversReportPage() {
  const { days, setDays, range } = useReportRange()
  const query = useQuery({ queryKey: [...queryKeys.reports, 'drivers', range], queryFn: () => reportsApi.drivers(range) })
  const chart = useMemo(
    () =>
      (query.data?.daily ?? []).map((d) => ({
        day: d.day,
        value: d.total,
        headline: `${formatNumber(d.total)} راننده`,
        lines: [`تایید شده: ${formatNumber(d.approved)}`, `رد شده: ${formatNumber(d.rejected)}`, `در انتظار: ${formatNumber(d.pending)}`],
      })),
    [query.data],
  )

  return (
    <>
      <PageHeader icon={Truck} title="گزارش وضعیت رانندگان" description="رانندگان معرفی‌شده برای حواله‌ها در بازه انتخابی به تفکیک نتیجه بررسی" />
      <RangeTabs days={days} onChange={setDays} />
      <ReportBody query={query}>
        {(data) => (
          <>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Kpi icon={Truck} label="رانندگان معرفی‌شده" value={formatNumber(data.totals.total)} />
              <Kpi icon={CheckCircle2} label="تایید شده" value={formatNumber(data.totals.approved)} tone="success" />
              <Kpi icon={XCircle} label="رد شده" value={formatNumber(data.totals.rejected)} tone="danger" />
              <Kpi icon={Clock} label="در انتظار بررسی" value={formatNumber(data.totals.pending)} tone="warning" />
            </div>
            <DailyBarChart title="رانندگان معرفی‌شده به تفکیک روز" description="تعداد راننده" data={chart} icon={Truck} />
          </>
        )}
      </ReportBody>
    </>
  )
}
