import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { BarChart3, ChevronLeft, ClipboardList, Plus, ShoppingCart } from 'lucide-react'
import { portalOrdersApi } from '@/api/services'
import { OrderStatusBadge } from '@/components/orders/OrderStepper'
import { DataTable, type Column } from '@/components/table/DataTable'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { DateTimeCell } from '@/components/ui/DateTimeCell'
import { ErrorState } from '@/components/ui/ErrorState'
import { EmptyState, Skeleton } from '@/components/ui/Feedback'
import { PageHeader } from '@/components/ui/PageHeader'
import { SearchableSelect } from '@/components/ui/SearchableSelect'
import { queryKeys } from '@/hooks/queries'
import { useMediaQuery } from '@/hooks/useMediaQuery'
import { usePagedTable } from '@/hooks/useServerTable'
import { formatJalaliDate, formatJalaliDateTime } from '@/lib/date'
import { formatKg, formatNumber, formatRial } from '@/lib/format'
import { buyerHintForStatus, STATUS_OPTIONS } from '@/lib/orders'
import { cn } from '@/lib/utils'
import type { OrderListRecord } from '@/types'

const PAGE_SIZE = 10
const FILTERS = [
  { value: '', label: 'همه' },
  { value: 'AWAITING_PAYMENT', label: 'منتظر پرداخت' },
  { value: 'LOADING', label: 'در حال بارگیری' },
  { value: 'COMPLETED', label: 'تکمیل شده' },
]

const tableColumns: Column<OrderListRecord>[] = [
  {
    key: 'number',
    header: 'شماره',
    primary: true,
    value: (o) => o.number,
    cell: (o) => <span className="font-bold text-primary">#{formatNumber(o.number)}</span>,
  },
  {
    key: 'items',
    header: 'کالاها',
    sortable: false,
    value: (o) => o.itemsSummary.join('، '),
    cell: (o) => <span className="line-clamp-2 max-w-72 text-[13px]">{o.itemsSummary.join('، ')}</span>,
  },
  { key: 'weight', header: 'وزن', sortable: false, value: (o) => formatKg(o.actualWeightKg ?? o.approxWeightKg) },
  { key: 'payableAmount', header: 'مبلغ', value: (o) => formatRial(o.finalPayable ?? o.payableAmount) },
  { key: 'paid', header: 'پرداخت‌شده', sortable: false, value: (o) => formatRial(o.paidAmount) },
  {
    key: 'remittance',
    header: 'حواله',
    sortable: false,
    value: (o) => o.remittanceNumber ?? '—',
    cell: (o) => (o.remittanceNumber ? <span dir="ltr" className="font-bold tabular-nums">{o.remittanceNumber}</span> : <span className="text-muted">—</span>),
  },
  { key: 'status', header: 'وضعیت', sortable: false, value: (o) => o.statusTitle, cell: (o) => <OrderStatusBadge status={o.status} /> },
  {
    key: 'next',
    header: 'مرحله بعد',
    sortable: false,
    exportable: false,
    cell: (o) => <span className="text-xs text-muted">{buyerHintForStatus(o.status)}</span>,
  },
  { key: 'createdAt', header: 'ثبت', value: (o) => formatJalaliDateTime(o.createdAt), sortValue: (o) => new Date(o.createdAt).getTime(), cell: (o) => <DateTimeCell value={o.createdAt} /> },
]

/** Desktop: the same table the staff use, server paged. */
function OrdersTable() {
  const navigate = useNavigate()
  const [status, setStatus] = useState('')
  const { rows, query, server } = usePagedTable<OrderListRecord>({
    queryKey: [...queryKeys.portal, 'orders-table'],
    fetcher: (params) => portalOrdersApi.page({ ...params, status: status || undefined }),
    filters: { status },
    initialSort: { key: 'createdAt', dir: 'desc' },
  })

  return (
    <DataTable<OrderListRecord>
      title="سفارش‌های من"
      columns={tableColumns}
      data={rows}
      rowKey={(o) => o.id}
      hideIndex
      loading={query.isLoading}
      server={server}
      onRowClick={(o) => navigate(`/portal/orders/${o.id}`)}
      searchPlaceholder="شماره سفارش یا حواله..."
      emptyIcon={ShoppingCart}
      emptyTitle="سفارشی ثبت نشده"
      emptyDescription="اولین سفارش خود را از فروشگاه محصولات ثبت کنید."
      emptyAction={
        <Link to="/portal/orders/new">
          <Button icon={<Plus className="size-4" />}>ثبت سفارش</Button>
        </Link>
      }
      activeFilterCount={status ? 1 : 0}
      onClearFilters={() => setStatus('')}
      filters={<SearchableSelect label="وضعیت" size="compact" options={STATUS_OPTIONS} value={status} onChange={setStatus} allLabel="همه وضعیت‌ها" />}
    />
  )
}

export default function PortalOrdersPage() {
  const wide = useMediaQuery('(min-width: 1280px)')
  return (
    <>
      <PageHeader
        icon={ClipboardList}
        title="سفارش‌های من"
        description="وضعیت هر سفارش را از ثبت تا خروج بار دنبال کنید"
        actions={
          <div className="flex flex-wrap gap-2 max-sm:w-full">
            <Link to="/portal/order-reports" className="max-sm:flex-1">
              <Button variant="secondary" icon={<BarChart3 className="size-4" />} className="max-sm:w-full">
                گزارش سفارش‌ها
              </Button>
            </Link>
            <Link to="/portal/orders/new" className="max-sm:flex-1">
              <Button icon={<Plus className="size-4" />} className="max-sm:w-full">
                سفارش جدید
              </Button>
            </Link>
          </div>
        }
      />
      {wide ? <OrdersTable /> : <OrdersCards />}
    </>
  )
}

/** Phones and tablets: tappable cards with a status filter. */
function OrdersCards() {
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: [...queryKeys.portal, 'orders', status, page],
    queryFn: () => portalOrdersApi.page({ page, pageSize: PAGE_SIZE, status: status || undefined, sortBy: 'createdAt', sortDir: 'desc' }),
    placeholderData: keepPreviousData,
    staleTime: 0,
    refetchOnMount: 'always',
  })

  return (
    <>
      <div className="-mx-4 mb-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0" role="tablist" aria-label="فیلتر وضعیت">
        {FILTERS.map((f) => (
          <button
            key={f.value || 'all'}
            type="button"
            role="tab"
            aria-selected={status === f.value}
            onClick={() => {
              setStatus(f.value)
              setPage(1)
            }}
            className={cn(
              'shrink-0 rounded-full border px-3.5 py-1.5 text-[13px] font-medium transition',
              status === f.value ? 'border-primary bg-primary text-primary-fg' : 'border-line bg-surface text-muted hover:border-primary/50 hover:text-fg',
            )}
          >
            {f.label}
          </button>
        ))}
      </div>

      {isLoading ? (
        <div className="space-y-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-32 rounded-2xl" />
          ))}
        </div>
      ) : error ? (
        <ErrorState error={error} onRetry={() => void refetch()} />
      ) : !data || data.items.length === 0 ? (
        <Card>
          <EmptyState
            icon={ShoppingCart}
            title="سفارشی ثبت نشده"
            description="اولین سفارش خود را ثبت کنید."
            action={
              <Link to="/portal/orders/new">
                <Button icon={<Plus className="size-4" />}>ثبت سفارش</Button>
              </Link>
            }
          />
        </Card>
      ) : (
        <>
          <ul className="grid gap-3 lg:grid-cols-2">
            {data.items.map((o) => (
              <li key={o.id}>
                <Link to={`/portal/orders/${o.id}`} className="block rounded-2xl border border-line bg-surface p-4 shadow-card transition hover:border-primary/50 active:scale-[0.99]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-base font-extrabold text-fg">سفارش #{formatNumber(o.number)}</span>
                    <OrderStatusBadge status={o.status} />
                  </div>
                  <p className="mt-2 line-clamp-2 text-[13px] leading-6 text-muted">{o.itemsSummary.join('، ')}</p>
                  <div className="mt-3 flex items-end justify-between gap-2 border-t border-line pt-3">
                    <div>
                      <p className="text-[11px] text-muted">{formatJalaliDate(o.createdAt)} · {formatKg(o.actualWeightKg ?? o.approxWeightKg)}</p>
                      <p className="text-[15px] font-extrabold text-fg">{formatRial(o.finalPayable ?? o.payableAmount)}</p>
                    </div>
                    {o.remittanceNumber && (
                      <span className="rounded-lg bg-primary-soft px-2.5 py-1 text-xs font-bold text-primary">
                        حواله <span dir="ltr">{o.remittanceNumber}</span>
                      </span>
                    )}
                  </div>
                  <p className="mt-2 flex items-center justify-between gap-2 text-xs text-primary">
                    <span className="line-clamp-1">{buyerHintForStatus(o.status)}</span>
                    <ChevronLeft className="size-4 shrink-0" aria-hidden />
                  </p>
                </Link>
              </li>
            ))}
          </ul>
          {data.totalPages > 1 && (
            <div className="mt-5 flex items-center justify-between gap-3">
              <Button variant="secondary" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                قبلی
              </Button>
              <span className="text-[13px] text-muted">
                صفحه {formatNumber(page)} از {formatNumber(data.totalPages)}
              </span>
              <Button variant="secondary" disabled={page >= data.totalPages} onClick={() => setPage((p) => p + 1)}>
                بعدی
              </Button>
            </div>
          )}
        </>
      )}
    </>
  )
}
