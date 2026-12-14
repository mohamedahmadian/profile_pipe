import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ClipboardList, Scale, ShoppingCart } from 'lucide-react'
import { reportsApi } from '@/api/services'
import { DataTable, type Column } from '@/components/table/DataTable'
import { PageHeader } from '@/components/ui/PageHeader'
import { queryKeys } from '@/hooks/queries'
import { formatJalaliDate } from '@/lib/date'
import { formatKg, formatNumber } from '@/lib/format'
import type { WeighingDailyReport } from '@/types'
import { DailyBarChart, Kpi, RangeTabs, ReportBody, useReportRange } from './shared'

type Row = WeighingDailyReport['daily'][number]

const columns: Column<Row>[] = [
  { key: 'day', header: 'تاریخ', primary: true, value: (r) => formatJalaliDate(`${r.day}T12:00:00`), sortValue: (r) => r.day },
  { key: 'weighings', header: 'تعداد توزین', cell: (r) => formatNumber(r.weighings) },
  { key: 'orders', header: 'تعداد سفارش', cell: (r) => formatNumber(r.orders) },
  { key: 'weight', header: 'جمع وزن', cell: (r) => <span className="font-bold text-fg">{formatKg(r.weight)}</span> },
]

export default function WeighingDailyReportPage() {
  const { days, setDays, range } = useReportRange()
  const query = useQuery({ queryKey: [...queryKeys.reports, 'weighing-daily', range], queryFn: () => reportsApi.weighingDaily(range) })
  const chart = useMemo(
    () => (query.data?.daily ?? []).map((d) => ({ day: d.day, value: Math.round(d.weight), headline: formatKg(d.weight), lines: [`${formatNumber(d.weighings)} توزین · ${formatNumber(d.orders)} سفارش`] })),
    [query.data],
  )

  return (
    <>
      <PageHeader icon={Scale} title="گزارش توزین روزانه" description="تعداد و وزن توزین‌های ثبت‌شده در باسکول به تفکیک روز" />
      <RangeTabs days={days} onChange={setDays} />
      <ReportBody query={query}>
        {(data) => (
          <>
            <div className="grid gap-3 sm:grid-cols-3">
              <Kpi icon={ClipboardList} label="تعداد توزین" value={formatNumber(data.totals.weighings)} />
              <Kpi icon={ShoppingCart} label="تعداد سفارش" value={formatNumber(data.totals.orders)} tone="success" />
              <Kpi icon={Scale} label="جمع وزن" value={formatKg(data.totals.weightKg)} tone="warning" />
            </div>
            <DailyBarChart title="وزن توزین‌شده در هر روز" description="وزن به کیلوگرم" data={chart} icon={Scale} />
            <DataTable<Row>
              title="گزارش توزین روزانه"
              columns={columns}
              data={[...data.daily].reverse()}
              rowKey={(r) => r.day}
              searchPlaceholder="جستجو..."
              emptyIcon={Scale}
              emptyTitle="توزینی در این بازه ثبت نشده است"
            />
          </>
        )}
      </ReportBody>
    </>
  )
}
