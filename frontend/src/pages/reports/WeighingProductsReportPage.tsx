import { useQuery } from '@tanstack/react-query'
import { ClipboardList, Package, Scale } from 'lucide-react'
import { reportsApi } from '@/api/services'
import { DataTable, type Column } from '@/components/table/DataTable'
import { PageHeader } from '@/components/ui/PageHeader'
import { queryKeys } from '@/hooks/queries'
import { formatKg, formatNumber, formatRial } from '@/lib/format'
import type { WeighingProductsReport } from '@/types'
import { Kpi, RangeTabs, ReportBody, useReportRange } from './shared'

type Row = WeighingProductsReport['items'][number]

const columns: Column<Row>[] = [
  { key: 'productName', header: 'کالا', primary: true },
  { key: 'weighings', header: 'تعداد توزین', cell: (r) => formatNumber(r.weighings) },
  { key: 'weight', header: 'جمع وزن', cell: (r) => <span className="font-bold text-fg">{formatKg(r.weight)}</span> },
  { key: 'amount', header: 'مبلغ نهایی', cell: (r) => formatRial(Math.round(r.amount)) },
]

export default function WeighingProductsReportPage() {
  const { days, setDays, range } = useReportRange()
  const query = useQuery({ queryKey: [...queryKeys.reports, 'weighing-products', range], queryFn: () => reportsApi.weighingProducts(range) })

  return (
    <>
      <PageHeader icon={Package} title="گزارش توزین به تفکیک کالا" description="وزن توزین‌شده و مبلغ نهایی هر کالا در بازه انتخابی" />
      <RangeTabs days={days} onChange={setDays} />
      <ReportBody query={query}>
        {(data) => (
          <>
            <div className="grid gap-3 sm:grid-cols-3">
              <Kpi icon={Package} label="تعداد کالا" value={formatNumber(data.totals.products)} />
              <Kpi icon={ClipboardList} label="تعداد توزین" value={formatNumber(data.totals.weighings)} tone="success" />
              <Kpi icon={Scale} label="جمع وزن" value={formatKg(data.totals.weightKg)} tone="warning" />
            </div>
            <DataTable<Row>
              title="گزارش توزین به تفکیک کالا"
              columns={columns}
              data={data.items}
              rowKey={(r) => r.productName}
              searchPlaceholder="نام کالا..."
              emptyIcon={Package}
              emptyTitle="توزینی در این بازه ثبت نشده است"
            />
          </>
        )}
      </ReportBody>
    </>
  )
}
