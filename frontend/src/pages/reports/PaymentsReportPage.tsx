import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { CheckCircle2, Clock, Wallet, XCircle } from 'lucide-react'
import { reportsApi } from '@/api/services'
import { DataTable, type Column } from '@/components/table/DataTable'
import { Badge } from '@/components/ui/Feedback'
import { PageHeader } from '@/components/ui/PageHeader'
import { queryKeys } from '@/hooks/queries'
import { formatNumber, formatRial } from '@/lib/format'
import { PAYMENT_METHOD_LABEL, PAYMENT_STATUS_META } from '@/lib/orders'
import type { PaymentsReport } from '@/types'
import { DailyBarChart, Kpi, RangeTabs, ReportBody, useReportRange } from './shared'

type Row = PaymentsReport['byMethod'][number]

const columns: Column<Row>[] = [
  { key: 'method', header: 'روش پرداخت', primary: true, value: (r) => PAYMENT_METHOD_LABEL[r.method] },
  {
    key: 'status',
    header: 'وضعیت',
    value: (r) => PAYMENT_STATUS_META[r.status].title,
    cell: (r) => (
      <Badge tone={PAYMENT_STATUS_META[r.status].tone} dot>
        {PAYMENT_STATUS_META[r.status].title}
      </Badge>
    ),
  },
  { key: 'count', header: 'تعداد', cell: (r) => formatNumber(r.count) },
  { key: 'amount', header: 'جمع مبلغ', cell: (r) => <span className="font-bold text-fg">{formatRial(Math.round(r.amount))}</span> },
]

export default function PaymentsReportPage() {
  const { days, setDays, range } = useReportRange()
  const query = useQuery({ queryKey: [...queryKeys.reports, 'payments', range], queryFn: () => reportsApi.payments(range) })
  const chart = useMemo(
    () => (query.data?.daily ?? []).map((d) => ({ day: d.day, value: Math.round(d.amount / 1_000_000), headline: formatRial(d.amount), lines: [`${formatNumber(d.count)} پرداخت`] })),
    [query.data],
  )

  return (
    <>
      <PageHeader icon={Wallet} title="گزارش پرداخت‌ها" description="پرداخت‌های ثبت‌شده در بازه انتخابی به تفکیک روش و وضعیت" />
      <RangeTabs days={days} onChange={setDays} />
      <ReportBody query={query}>
        {(data) => (
          <>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <Kpi icon={CheckCircle2} label={`تایید شده (${formatNumber(data.totals.approvedCount)} پرداخت)`} value={formatRial(Math.round(data.totals.approvedAmount))} tone="success" />
              <Kpi icon={Clock} label={`در انتظار تایید (${formatNumber(data.totals.pendingCount)} پرداخت)`} value={formatRial(Math.round(data.totals.pendingAmount))} tone="warning" />
              <Kpi icon={XCircle} label={`تایید نشده (${formatNumber(data.totals.rejectedCount)} پرداخت)`} value={formatRial(Math.round(data.totals.rejectedAmount))} tone="danger" />
            </div>
            <DailyBarChart title="پرداخت‌های تایید شده به تفکیک روز" description="مبلغ به میلیون ریال" data={chart} icon={Wallet} />
            <DataTable<Row>
              title="گزارش پرداخت‌ها"
              columns={columns}
              data={data.byMethod}
              rowKey={(r) => `${r.method}-${r.status}`}
              hideIndex
              searchPlaceholder="جستجو..."
              emptyIcon={Wallet}
              emptyTitle="پرداختی در این بازه نیست"
            />
          </>
        )}
      </ReportBody>
    </>
  )
}
