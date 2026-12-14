import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link, useNavigate } from 'react-router-dom'
import { Package, Plus, Scale, ShoppingCart } from 'lucide-react'
import { customersApi, ordersApi } from '@/api/services'
import { OrderStatusBadge } from '@/components/orders/OrderStepper'
import { DataTable, type Column } from '@/components/table/DataTable'
import { Button } from '@/components/ui/Button'
import { DateTimeCell } from '@/components/ui/DateTimeCell'
import { formatJalaliDateTime } from '@/lib/date'
import { PageHeader } from '@/components/ui/PageHeader'
import { JalaliDatePicker } from '@/components/ui/JalaliDatePicker'
import { MoneyInput } from '@/components/ui/MoneyInput'
import { SearchableSelect, toOptions } from '@/components/ui/SearchableSelect'
import { useAuth } from '@/context/AuthContext'
import { usePagedTable } from '@/hooks/useServerTable'
import { queryKeys } from '@/hooks/queries'
import { formatKg, formatNumber, formatRial } from '@/lib/format'
import { endOfIsoDay, startOfIsoDay } from '@/lib/jalali'
import { STATUS_OPTIONS } from '@/lib/orders'
import type { OrderListRecord } from '@/types'

/** Orders with more items than this show only an icon + count; items are listed on the details page. */
const MAX_INLINE_ITEMS = 2

const baseColumns: Column<OrderListRecord>[] = [
  {
    key: 'number',
    header: 'شماره',
    primary: true,
    value: (o) => o.number,
    cell: (o) => <span className="font-bold text-primary">#{formatNumber(o.number)}</span>,
  },
  { key: 'customer', header: 'مشتری', sortable: false, value: (o) => o.customerName, cell: (o) => <span className="font-medium text-fg">{o.customerName}</span> },
  {
    key: 'items',
    header: 'کالاها',
    sortable: false,
    value: (o) => o.itemsSummary.join('، '),
    cell: (o) =>
      o.itemsSummary.length <= MAX_INLINE_ITEMS ? (
        <span className="line-clamp-2 max-w-64 text-[13px]">{o.itemsSummary.join('، ')}</span>
      ) : (
        <span
          className="inline-flex items-center gap-1.5 rounded-full bg-primary-soft px-2.5 py-1 text-xs font-medium text-primary"
          title={`${formatNumber(o.itemsSummary.length)} کالا؛ برای مشاهده وارد جزئیات سفارش شوید`}
        >
          <Package className="size-3.5" />
          {formatNumber(o.itemsSummary.length)} کالا
        </span>
      ),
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
  { key: 'createdAt', header: 'ثبت', value: (o) => formatJalaliDateTime(o.createdAt), sortValue: (o) => new Date(o.createdAt).getTime(), cell: (o) => <DateTimeCell value={o.createdAt} /> },
]

const scaleColumns: Column<OrderListRecord>[] = [
  baseColumns[0],
  baseColumns[1],
  {
    key: 'remittance',
    header: 'شماره حواله',
    sortable: false,
    value: (o) => o.remittanceNumber ?? '—',
    cell: (o) => <span dir="ltr" className="text-base font-extrabold tabular-nums text-fg">{o.remittanceNumber}</span>,
  },
  baseColumns[2],
  baseColumns[3],
  {
    key: 'items',
    header: 'کالاها (توزین‌شده / کل)',
    sortable: false,
    value: (o) => `${o.weighedItemCount}/${o.itemCount}`,
  },
]

/** Orders list. With `preset="scale"` it becomes the weighbridge queue (orders being loaded). */
export default function OrdersPage({ preset }: { preset?: 'scale' }) {
  const { can } = useAuth()
  const navigate = useNavigate()
  const scale = preset === 'scale'
  const [status, setStatus] = useState('')
  const [customerId, setCustomerId] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [minAmount, setMinAmount] = useState('')
  const [maxAmount, setMaxAmount] = useState('')
  const effectiveStatus = scale ? 'LOADING' : status

  const customers = useQuery({
    queryKey: [...queryKeys.customers, 'all'],
    queryFn: customersApi.list,
    enabled: !scale && can('customers.list'),
  })
  const customerOptions = useMemo(() => toOptions(customers.data), [customers.data])

  const filterValues = { status, customerId, dateFrom, dateTo, minAmount, maxAmount }
  const activeFilterCount = scale ? 0 : Object.values(filterValues).filter(Boolean).length
  const clearFilters = () => {
    setStatus('')
    setCustomerId('')
    setDateFrom('')
    setDateTo('')
    setMinAmount('')
    setMaxAmount('')
  }

  const { rows, query, server } = usePagedTable<OrderListRecord>({
    queryKey: queryKeys.orders,
    fetcher: (params) =>
      ordersApi.page({
        ...params,
        status: effectiveStatus || undefined,
        customerId: customerId || undefined,
        from: dateFrom ? startOfIsoDay(dateFrom) : undefined,
        to: dateTo ? endOfIsoDay(dateTo) : undefined,
        minAmount: minAmount || undefined,
        maxAmount: maxAmount || undefined,
      }),
    filters: { status: effectiveStatus, customerId, dateFrom, dateTo, minAmount, maxAmount },
    initialSort: { key: 'createdAt', dir: 'desc' },
  })

  return (
    <>
      <PageHeader
        icon={scale ? Scale : ShoppingCart}
        title={scale ? 'باسکول' : 'سفارش‌ها'}
        description={
          scale
            ? 'سفارش‌های در حال بارگیری؛ با شماره حواله یا پلاک جستجو کنید و وزن هر خودرو را ثبت کنید'
            : 'پیش‌فاکتورها و سفارش‌های فروش از ثبت تا تکمیل'
        }
        actions={
          !scale &&
          can('orders.create') && (
            <Link to="/orders/new">
              <Button icon={<Plus className="size-4" />}>سفارش جدید</Button>
            </Link>
          )
        }
      />
      <DataTable<OrderListRecord>
        title={scale ? 'صف باسکول' : 'سفارش‌ها'}
        columns={scale ? scaleColumns : baseColumns}
        data={rows}
        rowKey={(o) => o.id}
        hideIndex
        loading={query.isLoading}
        server={server}
        onRowClick={(o) => navigate(`/orders/${o.id}`)}
        searchPlaceholder={scale ? 'شماره حواله، پلاک یا مشتری...' : 'شماره سفارش، مشتری، حواله یا پلاک...'}
        emptyIcon={scale ? Scale : ShoppingCart}
        emptyTitle={scale ? 'سفارشی برای توزین نیست' : 'سفارشی یافت نشد'}
        emptyDescription={scale ? 'پس از تایید راننده‌ها، سفارش‌ها در این صف نمایش داده می‌شوند.' : 'سفارش جدید ثبت کنید یا فیلترها را تغییر دهید.'}
        activeFilterCount={activeFilterCount}
        onClearFilters={scale ? undefined : clearFilters}
        filters={
          !scale && (
            <>
              <SearchableSelect
                label="وضعیت"
                size="compact"
                options={STATUS_OPTIONS}
                value={status}
                onChange={setStatus}
                allLabel="همه وضعیت‌ها"
              />
              {can('customers.list') && (
                <SearchableSelect
                  label="مشتری / شرکت"
                  size="compact"
                  options={customerOptions}
                  value={customerId}
                  onChange={setCustomerId}
                  allLabel="همه مشتریان"
                />
              )}
              <JalaliDatePicker label="از تاریخ" size="compact" value={dateFrom} max={dateTo || undefined} onChange={setDateFrom} />
              <JalaliDatePicker label="تا تاریخ" size="compact" value={dateTo} min={dateFrom || undefined} onChange={setDateTo} />
              <MoneyInput label="حداقل مبلغ" className="h-10" placeholder="۰" value={minAmount} onChange={setMinAmount} />
              <MoneyInput label="حداکثر مبلغ" className="h-10" placeholder="بدون سقف" value={maxAmount} onChange={setMaxAmount} />
            </>
          )
        }
      />
    </>
  )
}
