import { useQuery } from '@tanstack/react-query'
import { Briefcase, Scale, ShoppingCart, Users, Wallet } from 'lucide-react'
import { reportsApi } from '@/api/services'
import { DataTable, type Column } from '@/components/table/DataTable'
import { DateTimeCell } from '@/components/ui/DateTimeCell'
import { PageHeader } from '@/components/ui/PageHeader'
import { queryKeys } from '@/hooks/queries'
import { formatJalaliDateTime } from '@/lib/date'
import { formatKg, formatNumber, formatRial } from '@/lib/format'
import type { CustomersReport } from '@/types'
import { BalanceCell, Kpi, RangeTabs, ReportBody, useReportRange } from './shared'

type Row = CustomersReport['items'][number]

const columns: Column<Row>[] = [
  { key: 'name', header: 'مشتری', primary: true },
  { key: 'orders', header: 'تعداد سفارش', cell: (r) => formatNumber(r.orders) },
  { key: 'amount', header: 'جمع مبلغ', cell: (r) => <span className="font-bold text-fg">{formatRial(Math.round(r.amount))}</span> },
  { key: 'weight', header: 'جمع وزن', cell: (r) => formatKg(r.weight) },
  { key: 'balance', header: 'مانده حساب', cell: (r) => <BalanceCell value={r.balance} /> },
  { key: 'lastOrderAt', header: 'آخرین سفارش', value: (r) => formatJalaliDateTime(r.lastOrderAt), sortValue: (r) => new Date(r.lastOrderAt).getTime(), cell: (r) => <DateTimeCell value={r.lastOrderAt} /> },
]

export default function CustomersReportPage() {
  const { days, setDays, range } = useReportRange()
  const query = useQuery({ queryKey: [...queryKeys.reports, 'customers', range], queryFn: () => reportsApi.customers(range) })

  return (
    <>
      <PageHeader icon={Briefcase} title="گزارش مشتریان" description="خرید هر مشتری در بازه انتخابی، به‌همراه مانده حساب فعلی (سفارش‌های لغوشده حساب نمی‌شوند)" />
      <RangeTabs days={days} onChange={setDays} />
      <ReportBody query={query}>
        {(data) => (
          <>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Kpi icon={Users} label="مشتریان خریدار" value={formatNumber(data.totals.customers)} />
              <Kpi icon={ShoppingCart} label="تعداد سفارش" value={formatNumber(data.totals.orders)} />
              <Kpi icon={Wallet} label="جمع مبلغ فروش" value={formatRial(Math.round(data.totals.amount))} tone="success" />
              <Kpi icon={Scale} label="جمع وزن" value={formatKg(data.totals.weightKg)} tone="warning" />
            </div>
            <DataTable<Row>
              title="گزارش مشتریان"
              columns={columns}
              data={data.items}
              rowKey={(r) => r.id}
              searchPlaceholder="نام مشتری..."
              emptyIcon={Briefcase}
              emptyTitle="داده‌ای در این بازه نیست"
            />
          </>
        )}
      </ReportBody>
    </>
  )
}
