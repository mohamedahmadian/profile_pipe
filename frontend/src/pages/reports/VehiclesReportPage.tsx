import { useQuery } from '@tanstack/react-query'
import { ClipboardList, Truck } from 'lucide-react'
import { reportsApi } from '@/api/services'
import { DataTable, type Column } from '@/components/table/DataTable'
import { DateTimeCell } from '@/components/ui/DateTimeCell'
import { PageHeader } from '@/components/ui/PageHeader'
import { queryKeys } from '@/hooks/queries'
import { formatJalaliDateTime } from '@/lib/date'
import { formatNumber } from '@/lib/format'
import type { VehiclesReport } from '@/types'
import { Kpi, RangeTabs, ReportBody, useReportRange } from './shared'

type Row = VehiclesReport['items'][number]

const columns: Column<Row>[] = [
  { key: 'plate', header: 'پلاک', primary: true, cell: (r) => <span dir="ltr" className="font-bold text-fg">{r.plate}</span> },
  { key: 'name', header: 'راننده' },
  { key: 'phone', header: 'موبایل', cell: (r) => <span dir="ltr" className="text-start">{r.phone}</span> },
  { key: 'vehicleType', header: 'نوع خودرو', value: (r) => r.vehicleType ?? '—' },
  { key: 'trips', header: 'تعداد معرفی', cell: (r) => <span className="font-bold text-fg">{formatNumber(r.trips)}</span> },
  { key: 'approved', header: 'تایید شده', cell: (r) => formatNumber(r.approved) },
  { key: 'rejected', header: 'رد شده', cell: (r) => formatNumber(r.rejected) },
  { key: 'pending', header: 'در انتظار', cell: (r) => formatNumber(r.pending) },
  { key: 'lastAt', header: 'آخرین معرفی', value: (r) => formatJalaliDateTime(r.lastAt), sortValue: (r) => new Date(r.lastAt).getTime(), cell: (r) => <DateTimeCell value={r.lastAt} /> },
]

export default function VehiclesReportPage() {
  const { days, setDays, range } = useReportRange()
  const query = useQuery({ queryKey: [...queryKeys.reports, 'vehicles', range], queryFn: () => reportsApi.vehicles(range) })

  return (
    <>
      <PageHeader icon={ClipboardList} title="گزارش خودروها (به تفکیک پلاک)" description="تعداد دفعات معرفی هر خودرو برای حواله‌ها و نتیجه بررسی آن‌ها در بازه انتخابی" />
      <RangeTabs days={days} onChange={setDays} />
      <ReportBody query={query}>
        {(data) => (
          <>
            <div className="grid gap-3 sm:grid-cols-2">
              <Kpi icon={Truck} label="تعداد خودرو" value={formatNumber(data.totals.vehicles)} />
              <Kpi icon={ClipboardList} label="تعداد کل معرفی" value={formatNumber(data.totals.trips)} tone="success" />
            </div>
            <DataTable<Row>
              title="گزارش خودروها"
              columns={columns}
              data={data.items}
              rowKey={(r) => r.plate}
              searchPlaceholder="پلاک، راننده یا موبایل..."
              emptyIcon={Truck}
              emptyTitle="راننده‌ای در این بازه معرفی نشده است"
            />
          </>
        )}
      </ReportBody>
    </>
  )
}
