import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { BarChart3, CheckCircle2, Clock, Wallet, XCircle } from 'lucide-react'
import { portalApi } from '@/api/services'
import { DataTable, type Column } from '@/components/table/DataTable'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { DateTimeCell } from '@/components/ui/DateTimeCell'
import { Badge } from '@/components/ui/Feedback'
import { JalaliDatePicker } from '@/components/ui/JalaliDatePicker'
import { PageHeader } from '@/components/ui/PageHeader'
import { SearchableSelect } from '@/components/ui/SearchableSelect'
import { queryKeys } from '@/hooks/queries'
import { formatJalaliDateTime } from '@/lib/date'
import { formatNumber, formatRial } from '@/lib/format'
import { endOfIsoDay, startOfIsoDay } from '@/lib/jalali'
import { rialWords } from '@/lib/moneyWords'
import { PAYMENT_METHOD_LABEL, PAYMENT_STATUS_META } from '@/lib/orders'
import { CategoryBarChart, DailyBarChart, Kpi, RangeTabs, ReportBody, useReportRange } from '@/pages/reports/shared'
import type { PaymentMethod, PortalPaymentReport } from '@/types'

type PaymentRow = PortalPaymentReport['items'][number]
type MethodRow = PortalPaymentReport['byMethod'][number]

const STATUS_FILTERS = [
  { value: 'PENDING', label: 'در انتظار تایید' },
  { value: 'APPROVED', label: 'تایید شده' },
  { value: 'REJECTED', label: 'تایید نشد' },
]

const METHOD_FILTERS = (Object.keys(PAYMENT_METHOD_LABEL) as PaymentMethod[]).map((value) => ({
  value,
  label: PAYMENT_METHOD_LABEL[value],
}))

const paymentColumns: Column<PaymentRow>[] = [
  {
    key: 'orderNumber',
    header: 'شماره سفارش',
    primary: true,
    value: (p) => p.orderNumber,
    cell: (p) => <span className="font-bold text-primary">#{formatNumber(p.orderNumber)}</span>,
  },
  {
    key: 'amount',
    header: 'مبلغ',
    cell: (p) => (
      <span className="block">
        <span className="font-bold text-fg">{formatRial(Math.round(p.amount))}</span>
        <span className="mt-0.5 block text-[11px] font-normal text-muted">{rialWords(p.amount)}</span>
      </span>
    ),
  },
  { key: 'orderPayable', header: 'مبلغ سفارش', sortable: false, cell: (p) => formatRial(Math.round(p.orderPayable)) },
  { key: 'methodTitle', header: 'روش پرداخت', sortable: false },
  {
    key: 'status',
    header: 'وضعیت',
    sortable: false,
    value: (p) => p.statusTitle,
    cell: (p) => (
      <Badge tone={PAYMENT_STATUS_META[p.status].tone} dot>
        {PAYMENT_STATUS_META[p.status].title}
      </Badge>
    ),
  },
  { key: 'referenceNo', header: 'شماره پیگیری', sortable: false, value: (p) => p.referenceNo ?? '—' },
  {
    key: 'createdAt',
    header: 'ثبت',
    value: (p) => formatJalaliDateTime(p.createdAt),
    sortValue: (p) => new Date(p.createdAt).getTime(),
    cell: (p) => <DateTimeCell value={p.createdAt} />,
  },
]

const methodColumns: Column<MethodRow>[] = [
  { key: 'title', header: 'روش پرداخت', primary: true },
  { key: 'count', header: 'تعداد', cell: (r) => formatNumber(r.count) },
  {
    key: 'amount',
    header: 'جمع مبلغ',
    cell: (r) => (
      <span className="block">
        <span className="font-bold text-fg">{formatRial(Math.round(r.amount))}</span>
        <span className="mt-0.5 block text-[11px] font-normal text-muted">{rialWords(r.amount)}</span>
      </span>
    ),
  },
]

export default function PortalPaymentReportsPage() {
  const navigate = useNavigate()
  const { days, setDays, range: presetRange } = useReportRange()
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [status, setStatus] = useState('')
  const [method, setMethod] = useState('')

  const customRange = Boolean(dateFrom || dateTo)
  const range = useMemo(() => {
    if (!customRange) return presetRange
    return {
      from: dateFrom ? startOfIsoDay(dateFrom) : undefined,
      to: dateTo ? endOfIsoDay(dateTo) : new Date().toISOString(),
    }
  }, [customRange, dateFrom, dateTo, presetRange])

  const params = useMemo(
    () => ({
      ...range,
      status: status || undefined,
      method: method || undefined,
    }),
    [range, status, method],
  )

  const query = useQuery({
    queryKey: [...queryKeys.portal, 'payment-reports', params],
    queryFn: () => portalApi.paymentReports(params),
  })

  const dailyAmount = useMemo(
    () =>
      (query.data?.daily ?? []).map((d) => ({
        day: d.day,
        value: Math.round(d.approvedAmount / 1_000_000),
        headline: formatRial(Math.round(d.approvedAmount)),
        lines: [`${formatNumber(d.count)} پرداخت`, `جمع ثبت‌شده: ${formatRial(Math.round(d.amount))}`],
      })),
    [query.data],
  )
  const statusChart = useMemo(
    () =>
      (query.data?.byStatus ?? []).map((s) => ({
        label: s.title,
        value: Math.round(s.amount / 1_000_000),
        headline: `${formatNumber(s.count)} پرداخت · ${formatRial(Math.round(s.amount))}`,
      })),
    [query.data],
  )
  const methodChart = useMemo(
    () =>
      (query.data?.byMethod ?? []).map((m) => ({
        label: m.title,
        value: Math.round(m.amount / 1_000_000),
        headline: `${formatNumber(m.count)} پرداخت · ${formatRial(Math.round(m.amount))}`,
      })),
    [query.data],
  )

  const activeFilterCount = [status, method, dateFrom, dateTo].filter(Boolean).length
  const clearFilters = () => {
    setStatus('')
    setMethod('')
    setDateFrom('')
    setDateTo('')
  }

  return (
    <>
      <PageHeader
        icon={Wallet}
        title="گزارش پرداخت‌ها"
        description="مبالغ پرداخت‌شده، وضعیت تایید و روش پرداخت در بازه انتخابی"
      />

      <RangeTabs
        days={customRange ? 0 : days}
        onChange={(next) => {
          setDays(next)
          setDateFrom('')
          setDateTo('')
        }}
      />

      <Card className="mb-5 p-4">
        <div className="mb-3 flex items-center justify-between gap-3">
          <p className="text-sm font-bold text-fg">پارامترهای گزارش</p>
          {activeFilterCount > 0 && (
            <Button variant="ghost" size="sm" onClick={clearFilters}>
              پاک کردن فیلترها
            </Button>
          )}
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <JalaliDatePicker label="از تاریخ" size="compact" value={dateFrom} max={dateTo || undefined} onChange={setDateFrom} />
          <JalaliDatePicker label="تا تاریخ" size="compact" value={dateTo} min={dateFrom || undefined} onChange={setDateTo} />
          <SearchableSelect label="وضعیت پرداخت" size="compact" options={STATUS_FILTERS} value={status} onChange={setStatus} allLabel="همه وضعیت‌ها" />
          <SearchableSelect label="روش پرداخت" size="compact" options={METHOD_FILTERS} value={method} onChange={setMethod} allLabel="همه روش‌ها" />
        </div>
      </Card>

      <ReportBody query={query}>
        {(data) => (
          <>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <Kpi icon={Wallet} label={`جمع پرداخت‌ها (${formatNumber(data.totals.count)})`} value={formatRial(Math.round(data.totals.amount))} />
              <Kpi icon={CheckCircle2} label={`تایید شده (${formatNumber(data.totals.approvedCount)})`} value={formatRial(Math.round(data.totals.approvedAmount))} tone="success" />
              <Kpi icon={Clock} label={`در انتظار تایید (${formatNumber(data.totals.pendingCount)})`} value={formatRial(Math.round(data.totals.pendingAmount))} tone="warning" />
              <Kpi icon={XCircle} label={`تایید نشده (${formatNumber(data.totals.rejectedCount)})`} value={formatRial(Math.round(data.totals.rejectedAmount))} tone="danger" />
              <Kpi icon={BarChart3} label="میانگین مبلغ پرداخت" value={formatRial(Math.round(data.totals.avgAmount))} />
            </div>
            <p className="text-xs text-muted">{rialWords(data.totals.approvedAmount) ? `جمع تاییدشده: ${rialWords(data.totals.approvedAmount)}` : ''}</p>

            <div className="grid gap-5 xl:grid-cols-2">
              <DailyBarChart title="پرداخت‌های تاییدشده روزانه" description="مبلغ به میلیون ریال" data={dailyAmount} icon={Wallet} emptyTitle="پرداختی در این بازه نیست" />
              <CategoryBarChart title="پرداخت‌ها بر اساس وضعیت" description="مبلغ به میلیون ریال" data={statusChart} icon={BarChart3} />
            </div>

            <CategoryBarChart title="پرداخت‌ها بر اساس روش" description="مبلغ به میلیون ریال" data={methodChart} icon={Wallet} emptyTitle="پرداختی در این بازه نیست" />

            <DataTable<MethodRow>
              title="جمع روش‌های پرداخت"
              columns={methodColumns}
              data={data.byMethod}
              rowKey={(r) => r.method}
              hideIndex
              searchPlaceholder="روش پرداخت..."
              emptyIcon={Wallet}
              emptyTitle="پرداختی در این بازه نیست"
            />

            <DataTable<PaymentRow>
              title="فهرست پرداخت‌ها"
              columns={paymentColumns}
              data={data.items}
              rowKey={(p) => p.id}
              hideIndex
              searchPlaceholder="شماره سفارش یا پیگیری..."
              emptyIcon={Wallet}
              emptyTitle="پرداختی با این پارامترها نیست"
              emptyDescription="بازه زمانی یا فیلترها را تغییر دهید."
              onRowClick={(p) => navigate(`/portal/orders/${p.orderId}`)}
            />
          </>
        )}
      </ReportBody>
    </>
  )
}
