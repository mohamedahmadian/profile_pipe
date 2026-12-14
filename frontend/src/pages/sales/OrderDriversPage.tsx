import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Check, Truck, X } from 'lucide-react'
import { getErrorMessage } from '@/api/client'
import { ordersApi, orderDriversApi } from '@/api/services'
import { ReasonModal } from '@/components/orders/common'
import { ORDER_KEYS } from '@/components/orders/keys'
import { DataTable, type Column } from '@/components/table/DataTable'
import { Button } from '@/components/ui/Button'
import { DateTimeCell } from '@/components/ui/DateTimeCell'
import { formatJalaliDateTime } from '@/lib/date'
import { Badge } from '@/components/ui/Feedback'
import { PageHeader } from '@/components/ui/PageHeader'
import { SearchableSelect } from '@/components/ui/SearchableSelect'
import { useAuth } from '@/context/AuthContext'
import { queryKeys } from '@/hooks/queries'
import { usePagedTable } from '@/hooks/useServerTable'
import { formatNumber } from '@/lib/format'
import { DRIVER_STATUS_META } from '@/lib/orders'
import type { OrderDriverQueueRecord } from '@/types'

const STATUS_FILTERS = [
  { value: 'PENDING', label: 'در انتظار تایید' },
  { value: 'APPROVED', label: 'تایید شده' },
  { value: 'REJECTED', label: 'تایید نشد' },
]

export default function OrderDriversPage() {
  const { can } = useAuth()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [status, setStatus] = useState('PENDING')
  const [rejecting, setRejecting] = useState<OrderDriverQueueRecord | null>(null)
  const canReview = can('order-drivers.review')

  const { rows, query, server } = usePagedTable<OrderDriverQueueRecord>({
    queryKey: queryKeys.orderDrivers,
    fetcher: (params) => orderDriversApi.page({ ...params, status: status || undefined }),
    filters: { status },
    initialSort: { key: 'createdAt', dir: 'desc' },
  })

  const refresh = () => {
    for (const key of ORDER_KEYS) void queryClient.invalidateQueries({ queryKey: key })
  }
  const approve = useMutation({
    mutationFn: (d: OrderDriverQueueRecord) => ordersApi.approveDriver(d.id),
    onSuccess: () => {
      toast.success('راننده تایید شد و به خریدار اطلاع داده شد')
      refresh()
    },
    onError: (error) => toast.error(getErrorMessage(error)),
  })
  const reject = useMutation({
    mutationFn: ({ driver, note }: { driver: OrderDriverQueueRecord; note: string }) => ordersApi.rejectDriver(driver.id, note),
    onSuccess: () => {
      toast.success('راننده رد شد و به خریدار اطلاع داده شد')
      setRejecting(null)
      refresh()
    },
    onError: (error) => toast.error(getErrorMessage(error)),
  })

  const columns: Column<OrderDriverQueueRecord>[] = [
    { key: 'name', header: 'راننده', primary: true, sortable: false, value: (d) => d.name, cell: (d) => <span className="font-bold text-fg">{d.name}</span> },
    { key: 'plate', header: 'پلاک', sortable: false, value: (d) => d.plate, cell: (d) => <span dir="ltr" className="font-medium tabular-nums">{d.plate}</span> },
    { key: 'phone', header: 'موبایل', sortable: false, value: (d) => d.phone, cell: (d) => <span dir="ltr">{d.phone}</span> },
    { key: 'nationalId', header: 'کد ملی', sortable: false, value: (d) => d.nationalId ?? '—' },
    { key: 'vehicleType', header: 'نوع خودرو', sortable: false, value: (d) => d.vehicleType ?? '—' },
    {
      key: 'order',
      header: 'سفارش / حواله',
      sortable: false,
      value: (d) => `#${d.orderNumber} ${d.remittanceNumber ?? ''}`,
      cell: (d) => (
        <Link to={`/orders/${d.orderId}`} onClick={(e) => e.stopPropagation()} className="text-primary hover:underline">
          #{formatNumber(d.orderNumber)}
          {d.remittanceNumber && <span dir="ltr" className="ms-2 text-muted">{d.remittanceNumber}</span>}
        </Link>
      ),
    },
    { key: 'customerName', header: 'مشتری', sortable: false, value: (d) => d.customerName },
    {
      key: 'status',
      header: 'وضعیت',
      sortable: false,
      value: (d) => DRIVER_STATUS_META[d.status].title,
      cell: (d) => (
        <Badge tone={DRIVER_STATUS_META[d.status].tone} dot>
          {DRIVER_STATUS_META[d.status].title}
        </Badge>
      ),
    },
    { key: 'createdAt', header: 'ثبت', value: (d) => formatJalaliDateTime(d.createdAt), sortValue: (d) => new Date(d.createdAt).getTime(), cell: (d) => <DateTimeCell value={d.createdAt} /> },
  ]

  return (
    <>
      <PageHeader icon={Truck} title="رانندگان" description="بررسی و تایید راننده‌ها و خودروهایی که خریداران برای بارگیری معرفی کرده‌اند" />
      <DataTable<OrderDriverQueueRecord>
        title="رانندگان سفارش‌ها"
        columns={columns}
        data={rows}
        rowKey={(d) => d.id}
        loading={query.isLoading}
        server={server}
        onRowClick={(d) => navigate(`/orders/${d.orderId}`)}
        searchPlaceholder="نام، پلاک، موبایل یا شماره حواله..."
        emptyIcon={Truck}
        emptyTitle="راننده‌ای یافت نشد"
        emptyDescription="در این وضعیت راننده‌ای وجود ندارد."
        activeFilterCount={status ? 1 : 0}
        onClearFilters={() => setStatus('')}
        filters={<SearchableSelect label="وضعیت" size="compact" options={STATUS_FILTERS} value={status} onChange={setStatus} allLabel="همه" />}
        rowActions={(d) =>
          canReview && d.status === 'PENDING' ? (
            <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
              <Button size="sm" icon={<Check className="size-3.5" />} loading={approve.isPending && approve.variables?.id === d.id} onClick={() => approve.mutate(d)}>
                تایید
              </Button>
              <Button size="sm" variant="secondary" icon={<X className="size-3.5" />} onClick={() => setRejecting(d)}>
                رد
              </Button>
            </div>
          ) : null
        }
      />
      <ReasonModal
        open={Boolean(rejecting)}
        title="رد راننده"
        description={rejecting ? `${rejecting.name} · پلاک ${rejecting.plate}` : undefined}
        label="دلیل رد (برای خریدار پیامک می‌شود)"
        required
        danger
        confirmLabel="رد راننده"
        loading={reject.isPending}
        onClose={() => setRejecting(null)}
        onConfirm={(note) => rejecting && reject.mutate({ driver: rejecting, note })}
      />
    </>
  )
}
