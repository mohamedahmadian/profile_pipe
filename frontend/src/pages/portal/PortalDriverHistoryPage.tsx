import { Link, useNavigate, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ArrowRight, History, ShoppingCart } from 'lucide-react'
import { portalApi } from '@/api/services'
import { OrderStatusBadge } from '@/components/orders/OrderStepper'
import { DataTable, type Column } from '@/components/table/DataTable'
import { Button } from '@/components/ui/Button'
import { Breadcrumb } from '@/components/ui/Breadcrumb'
import { DateTimeCell } from '@/components/ui/DateTimeCell'
import { ErrorState } from '@/components/ui/ErrorState'
import { PageHeader } from '@/components/ui/PageHeader'
import { queryKeys } from '@/hooks/queries'
import { usePagedTable } from '@/hooks/useServerTable'
import { formatJalaliDateTime } from '@/lib/date'
import { formatKg, formatNumber, formatRial } from '@/lib/format'
import type { OrderListRecord } from '@/types'

const columns: Column<OrderListRecord>[] = [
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

export default function PortalDriverHistoryPage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const driverQuery = useQuery({
    queryKey: [...queryKeys.portal, 'drivers', id],
    queryFn: () => portalApi.driver(id),
    enabled: Boolean(id),
  })

  const { rows, query, server } = usePagedTable<OrderListRecord>({
    queryKey: [...queryKeys.portal, 'drivers', id, 'orders'],
    fetcher: (params) => portalApi.driverOrders(id, params),
    initialSort: { key: 'createdAt', dir: 'desc' },
  })

  const driver = driverQuery.data

  return (
    <>
      <Breadcrumb items={[{ label: 'رانندگان من', to: '/portal/drivers' }, { label: 'تاریخچه حمل بار' }]} />
      {driverQuery.error ? (
        <ErrorState error={driverQuery.error} onRetry={() => void driverQuery.refetch()} />
      ) : (
        <>
          <PageHeader
            icon={History}
            title={driver ? `تاریخچه حمل بار «${driver.name}»` : 'تاریخچه حمل بار'}
            description={
              driver
                ? `سفارش‌هایی که این راننده حمل کرده است · پلاک ${driver.plate} · ${formatNumber(driver.tripCount ?? 0)} حمل`
                : 'سفارش‌هایی که این راننده حمل کرده است'
            }
            actions={
              <Link to="/portal/drivers">
                <Button variant="secondary" icon={<ArrowRight className="size-4" />}>
                  بازگشت به رانندگان
                </Button>
              </Link>
            }
          />
          {query.error ? (
            <ErrorState error={query.error} onRetry={() => void query.refetch()} />
          ) : (
            <DataTable<OrderListRecord>
              title={driver ? `حمل بار ${driver.name}` : 'تاریخچه حمل بار'}
              columns={columns}
              data={rows}
              rowKey={(o) => o.id}
              hideIndex
              loading={query.isLoading || driverQuery.isLoading}
              server={server}
              onRowClick={(o) => navigate(`/portal/orders/${o.id}`)}
              searchPlaceholder="شماره سفارش یا حواله..."
              emptyIcon={ShoppingCart}
              emptyTitle="حمل باری ثبت نشده"
              emptyDescription="هنوز سفارشی توسط این راننده حمل نشده است."
            />
          )}
        </>
      )}
    </>
  )
}
