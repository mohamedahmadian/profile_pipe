import { Link, useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ClipboardList, ShoppingCart, Wallet } from 'lucide-react'
import { reportsApi } from '@/api/services'
import { OrderStatusBadge } from '@/components/orders/OrderStepper'
import { DataTable, type Column } from '@/components/table/DataTable'
import { Card, CardHeader } from '@/components/ui/Card'
import { DateTimeCell } from '@/components/ui/DateTimeCell'
import { EmptyState } from '@/components/ui/Feedback'
import { PageHeader } from '@/components/ui/PageHeader'
import { queryKeys } from '@/hooks/queries'
import { formatJalaliDateTime } from '@/lib/date'
import { formatNumber, formatRial } from '@/lib/format'
import type { OpenOrdersReport } from '@/types'
import { Kpi, ReportBody } from './shared'

type Row = OpenOrdersReport['items'][number]

/** 5 -> «۵ ساعت», 49 -> «۲ روز و ۱ ساعت». */
function formatAge(hours: number) {
  const h = Math.max(0, Math.floor(hours))
  if (h < 24) return `${formatNumber(h)} ساعت`
  const d = Math.floor(h / 24)
  return h % 24 ? `${formatNumber(d)} روز و ${formatNumber(h % 24)} ساعت` : `${formatNumber(d)} روز`
}

const columns: Column<Row>[] = [
  {
    key: 'number',
    header: 'سفارش',
    primary: true,
    cell: (r) => (
      <Link to={`/orders/${r.id}`} onClick={(e) => e.stopPropagation()} className="font-bold text-primary hover:underline">
        #{formatNumber(r.number)}
      </Link>
    ),
  },
  { key: 'customer', header: 'مشتری' },
  { key: 'status', header: 'وضعیت', cell: (r) => <OrderStatusBadge status={r.status} /> },
  { key: 'amount', header: 'مبلغ', cell: (r) => formatRial(Math.round(r.amount)) },
  { key: 'ageHours', header: 'مدت انتظار در این وضعیت', cell: (r) => formatAge(r.ageHours) },
  { key: 'createdAt', header: 'ثبت', value: (r) => formatJalaliDateTime(r.createdAt), sortValue: (r) => new Date(r.createdAt).getTime(), cell: (r) => <DateTimeCell value={r.createdAt} /> },
]

export default function OpenOrdersReportPage() {
  const navigate = useNavigate()
  const query = useQuery({ queryKey: [...queryKeys.reports, 'open-orders'], queryFn: reportsApi.openOrders, refetchInterval: 60_000 })

  return (
    <>
      <PageHeader icon={ClipboardList} title="گزارش سفارش‌های در جریان" description="سفارش‌هایی که هنوز تکمیل یا لغو نشده‌اند، به تفکیک وضعیت و مدت انتظار" />
      <ReportBody query={query}>
        {(data) => (
          <>
            <div className="grid gap-3 sm:grid-cols-2">
              <Kpi icon={ShoppingCart} label="سفارش‌های در جریان" value={formatNumber(data.totals.orders)} />
              <Kpi icon={Wallet} label="جمع مبلغ" value={formatRial(Math.round(data.totals.amount))} tone="success" />
            </div>
            <Card>
              <CardHeader title="به تفکیک وضعیت" />
              {data.byStatus.length === 0 ? (
                <EmptyState icon={ShoppingCart} title="سفارش در جریانی وجود ندارد" />
              ) : (
                <ul className="divide-y divide-line">
                  {data.byStatus.map((s) => (
                    <li key={s.status} className="flex flex-wrap items-center gap-3 px-4 py-3 sm:px-5">
                      <OrderStatusBadge status={s.status} />
                      <span className="text-sm font-extrabold text-fg">{formatNumber(s.count)} سفارش</span>
                      <span className="text-xs text-muted">{formatRial(Math.round(s.amount))}</span>
                      <span className="ms-auto text-xs text-muted">قدیمی‌ترین: {formatAge(s.oldestHours)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
            <DataTable<Row>
              title="سفارش‌های در جریان"
              columns={columns}
              data={data.items}
              rowKey={(r) => r.id}
              onRowClick={(r) => navigate(`/orders/${r.id}`)}
              searchPlaceholder="شماره سفارش یا مشتری..."
              emptyIcon={ShoppingCart}
              emptyTitle="سفارش در جریانی وجود ندارد"
            />
          </>
        )}
      </ReportBody>
    </>
  )
}
