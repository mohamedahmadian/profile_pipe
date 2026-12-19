import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ExternalLink, Receipt } from 'lucide-react'
import { portalApi } from '@/api/services'
import { DataTable, type Column } from '@/components/table/DataTable'
import { DateTimeCell } from '@/components/ui/DateTimeCell'
import { Badge } from '@/components/ui/Feedback'
import { Input } from '@/components/ui/Field'
import { JalaliDatePicker } from '@/components/ui/JalaliDatePicker'
import { PageHeader } from '@/components/ui/PageHeader'
import { SearchableSelect } from '@/components/ui/SearchableSelect'
import { queryKeys } from '@/hooks/queries'
import { usePagedTable } from '@/hooks/useServerTable'
import { formatJalaliDateTime } from '@/lib/date'
import { formatNumber, formatRial, toLatinDigits } from '@/lib/format'
import { endOfIsoDay, startOfIsoDay } from '@/lib/jalali'
import { PAYMENT_METHOD_LABEL, PAYMENT_STATUS_META } from '@/lib/orders'
import { assetUrl } from '@/lib/utils'
import type { PaymentMethod, PortalPaymentRecord } from '@/types'

const STATUS_FILTERS = [
  { value: 'PENDING', label: 'در انتظار تایید' },
  { value: 'APPROVED', label: 'تایید شده' },
  { value: 'REJECTED', label: 'تایید نشد' },
]

const METHOD_FILTERS = (Object.keys(PAYMENT_METHOD_LABEL) as PaymentMethod[]).map((value) => ({
  value,
  label: PAYMENT_METHOD_LABEL[value],
}))

const columns: Column<PortalPaymentRecord>[] = [
  {
    key: 'orderNumber',
    header: 'شماره فاکتور',
    primary: true,
    value: (p) => p.orderNumber,
    cell: (p) => (
      <Link to={`/portal/orders/${p.orderId}`} onClick={(e) => e.stopPropagation()} className="font-bold text-primary hover:underline">
        #{formatNumber(p.orderNumber)}
      </Link>
    ),
  },
  {
    key: 'amount',
    header: 'مبلغ',
    value: (p) => formatRial(p.amount),
    cell: (p) => <span className="font-bold text-fg">{formatRial(p.amount)}</span>,
  },
  { key: 'orderPayable', header: 'مبلغ فاکتور', sortable: false, value: (p) => formatRial(p.orderPayable) },
  {
    key: 'method',
    header: 'روش',
    sortable: false,
    value: (p) => PAYMENT_METHOD_LABEL[p.method] + (p.kind === 'EXTRA' ? ' (مابه‌التفاوت)' : ''),
  },
  { key: 'referenceNo', header: 'شماره پیگیری', sortable: false, value: (p) => p.referenceNo ?? '—' },
  {
    key: 'remittance',
    header: 'حواله',
    sortable: false,
    value: (p) => p.remittanceNumber ?? '—',
    cell: (p) => (p.remittanceNumber ? <span dir="ltr" className="font-bold tabular-nums">{p.remittanceNumber}</span> : <span className="text-muted">—</span>),
  },
  {
    key: 'receipt',
    header: 'فیش',
    sortable: false,
    exportable: false,
    cell: (p) =>
      p.receiptUrl ? (
        <a href={assetUrl(p.receiptUrl) ?? undefined} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} className="inline-flex items-center gap-1 text-[13px] text-primary hover:underline">
          مشاهده <ExternalLink className="size-3.5" aria-hidden />
        </a>
      ) : (
        <span className="text-muted">—</span>
      ),
  },
  {
    key: 'status',
    header: 'وضعیت',
    sortable: false,
    value: (p) => PAYMENT_STATUS_META[p.status].title,
    cell: (p) => (
      <Badge tone={PAYMENT_STATUS_META[p.status].tone} dot>
        {PAYMENT_STATUS_META[p.status].title}
      </Badge>
    ),
  },
  { key: 'createdAt', header: 'ثبت', value: (p) => formatJalaliDateTime(p.createdAt), sortValue: (p) => new Date(p.createdAt).getTime(), cell: (p) => <DateTimeCell value={p.createdAt} /> },
]

export default function PortalPaymentsPage() {
  const navigate = useNavigate()
  const [invoiceNumber, setInvoiceNumber] = useState('')
  const [status, setStatus] = useState('')
  const [method, setMethod] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')

  const filterValues = { invoiceNumber, status, method, dateFrom, dateTo }
  const activeFilterCount = Object.values(filterValues).filter(Boolean).length
  const clearFilters = () => {
    setInvoiceNumber('')
    setStatus('')
    setMethod('')
    setDateFrom('')
    setDateTo('')
  }

  const invoiceDigits = toLatinDigits(invoiceNumber).replace(/[^\d]/g, '')

  const { rows, query, server } = usePagedTable<PortalPaymentRecord>({
    queryKey: [...queryKeys.portal, 'payments'],
    fetcher: (params) =>
      portalApi.paymentsPage({
        ...params,
        invoiceNumber: invoiceDigits || undefined,
        status: status || undefined,
        method: method || undefined,
        from: dateFrom ? startOfIsoDay(dateFrom) : undefined,
        to: dateTo ? endOfIsoDay(dateTo) : undefined,
      }),
    filters: { invoiceNumber: invoiceDigits, status, method, dateFrom, dateTo },
    initialSort: { key: 'createdAt', dir: 'desc' },
  })

  return (
    <>
      <PageHeader icon={Receipt} title="پرداختی‌ها" description="همه پرداخت‌های ثبت‌شده برای سفارش‌های شما؛ با شماره فاکتور، بازه زمانی و وضعیت فیلتر کنید" />
      <DataTable<PortalPaymentRecord>
        title="پرداختی‌ها"
        columns={columns}
        data={rows}
        rowKey={(p) => p.id}
        hideIndex
        loading={query.isLoading}
        server={server}
        onRowClick={(p) => navigate(`/portal/orders/${p.orderId}`)}
        searchPlaceholder="شماره فاکتور، حواله یا پیگیری..."
        emptyIcon={Receipt}
        emptyTitle="پرداختی یافت نشد"
        emptyDescription="پس از ثبت پرداخت برای سفارش‌ها، فهرست اینجا نمایش داده می‌شود."
        activeFilterCount={activeFilterCount}
        onClearFilters={clearFilters}
        filters={
          <>
            <Input
              label="شماره فاکتور"
              inputMode="numeric"
              dir="ltr"
              className="h-10"
              placeholder="مثلاً ۱۲"
              value={invoiceNumber}
              onChange={(e) => setInvoiceNumber(e.target.value)}
            />
            <SearchableSelect label="وضعیت" size="compact" options={STATUS_FILTERS} value={status} onChange={setStatus} allLabel="همه وضعیت‌ها" />
            <SearchableSelect label="روش پرداخت" size="compact" options={METHOD_FILTERS} value={method} onChange={setMethod} allLabel="همه روش‌ها" />
            <JalaliDatePicker label="از تاریخ" size="compact" value={dateFrom} max={dateTo || undefined} onChange={setDateFrom} />
            <JalaliDatePicker label="تا تاریخ" size="compact" value={dateTo} min={dateFrom || undefined} onChange={setDateTo} />
          </>
        }
      />
    </>
  )
}
