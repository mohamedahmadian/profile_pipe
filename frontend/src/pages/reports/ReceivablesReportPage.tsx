import { useQuery } from '@tanstack/react-query'
import { TrendingDown, TrendingUp, Users } from 'lucide-react'
import { reportsApi } from '@/api/services'
import { DataTable, type Column } from '@/components/table/DataTable'
import { Badge } from '@/components/ui/Feedback'
import { DateTimeCell } from '@/components/ui/DateTimeCell'
import { PageHeader } from '@/components/ui/PageHeader'
import { queryKeys } from '@/hooks/queries'
import { formatJalaliDateTime } from '@/lib/date'
import { formatNumber, formatRial } from '@/lib/format'
import type { ReceivablesReport } from '@/types'
import { BalanceCell, Kpi, ReportBody } from './shared'

type Row = ReceivablesReport['items'][number]

const columns: Column<Row>[] = [
  { key: 'name', header: 'مشتری', primary: true },
  {
    key: 'type',
    header: 'وضعیت',
    value: (r) => (r.balance > 0 ? 'بستانکار' : 'بدهکار'),
    cell: (r) => (
      <Badge tone={r.balance > 0 ? 'success' : 'danger'} dot>
        {r.balance > 0 ? 'بستانکار' : 'بدهکار'}
      </Badge>
    ),
  },
  { key: 'balance', header: 'مانده حساب', cell: (r) => <BalanceCell value={r.balance} /> },
  { key: 'lastEntryAt', header: 'آخرین تراکنش', value: (r) => formatJalaliDateTime(r.lastEntryAt), sortValue: (r) => new Date(r.lastEntryAt).getTime(), cell: (r) => <DateTimeCell value={r.lastEntryAt} /> },
]

export default function ReceivablesReportPage() {
  const query = useQuery({ queryKey: [...queryKeys.reports, 'receivables'], queryFn: reportsApi.receivables })

  return (
    <>
      <PageHeader icon={TrendingDown} title="گزارش بدهکاران و بستانکاران" description="مانده حساب فعلی مشتریانی که به فروشنده بدهکار یا از او بستانکارند" />
      <ReportBody query={query}>
        {(data) => (
          <>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Kpi icon={TrendingDown} label="جمع بدهی مشتریان" value={formatRial(Math.round(data.totals.customerDebt))} tone="danger" />
              <Kpi icon={Users} label="تعداد بدهکاران" value={formatNumber(data.totals.debtors)} tone="danger" />
              <Kpi icon={TrendingUp} label="جمع بستانکاری مشتریان" value={formatRial(Math.round(data.totals.customerCredit))} tone="success" />
              <Kpi icon={Users} label="تعداد بستانکاران" value={formatNumber(data.totals.creditors)} tone="success" />
            </div>
            <DataTable<Row>
              title="گزارش بدهکاران و بستانکاران"
              columns={columns}
              data={data.items}
              rowKey={(r) => r.id}
              searchPlaceholder="نام مشتری..."
              emptyIcon={Users}
              emptyTitle="حساب باز مشتریان وجود ندارد"
              emptyDescription="هیچ مشتری بدهکار یا بستانکاری ثبت نشده است."
            />
          </>
        )}
      </ReportBody>
    </>
  )
}
