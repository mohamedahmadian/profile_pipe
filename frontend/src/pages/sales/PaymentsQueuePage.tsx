import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Check, ExternalLink, Wallet, X } from 'lucide-react'
import { getErrorMessage } from '@/api/client'
import { ordersApi, paymentsApi } from '@/api/services'
import { ReasonModal } from '@/components/orders/common'
import { ORDER_KEYS } from '@/components/orders/keys'
import { DataTable, type Column } from '@/components/table/DataTable'
import { Button } from '@/components/ui/Button'
import { DateTimeCell } from '@/components/ui/DateTimeCell'
import { formatJalaliDateTime } from '@/lib/date'
import { Badge } from '@/components/ui/Feedback'
import { ConfirmDialog } from '@/components/ui/Modal'
import { PageHeader } from '@/components/ui/PageHeader'
import { SearchableSelect } from '@/components/ui/SearchableSelect'
import { useAuth } from '@/context/AuthContext'
import { queryKeys } from '@/hooks/queries'
import { usePagedTable } from '@/hooks/useServerTable'
import { formatNumber, formatRial } from '@/lib/format'
import { PAYMENT_METHOD_LABEL, PAYMENT_STATUS_META } from '@/lib/orders'
import { assetUrl } from '@/lib/utils'
import type { PaymentQueueRecord } from '@/types'

const STATUS_FILTERS = [
  { value: 'PENDING', label: 'در انتظار تایید' },
  { value: 'APPROVED', label: 'تایید شده' },
  { value: 'REJECTED', label: 'تایید نشد' },
]

export default function PaymentsQueuePage() {
  const { can } = useAuth()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [status, setStatus] = useState('PENDING')
  const [approving, setApproving] = useState<PaymentQueueRecord | null>(null)
  const [rejecting, setRejecting] = useState<PaymentQueueRecord | null>(null)
  const [revoking, setRevoking] = useState<PaymentQueueRecord | null>(null)
  const canReview = can('payments.review')

  const { rows, query, server } = usePagedTable<PaymentQueueRecord>({
    queryKey: queryKeys.payments,
    fetcher: (params) => paymentsApi.page({ ...params, status: status || undefined }),
    filters: { status },
    initialSort: { key: 'createdAt', dir: 'desc' },
  })

  const refresh = () => {
    for (const key of ORDER_KEYS) void queryClient.invalidateQueries({ queryKey: key })
  }
  const approve = useMutation({
    mutationFn: (p: PaymentQueueRecord) => ordersApi.approvePayment(p.id),
    onSuccess: (order) => {
      toast.success(order.remittanceNumber && order.status === 'REMITTANCE_ISSUED' ? `پرداخت تایید و حواله ${order.remittanceNumber} صادر شد` : 'پرداخت تایید شد')
      setApproving(null)
      refresh()
    },
    onError: (error) => {
      toast.error(getErrorMessage(error))
      setApproving(null)
    },
  })
  const reject = useMutation({
    mutationFn: ({ payment, note }: { payment: PaymentQueueRecord; note: string }) => ordersApi.rejectPayment(payment.id, note),
    onSuccess: () => {
      toast.success('پرداخت رد شد و به خریدار اطلاع داده شد')
      setRejecting(null)
      refresh()
    },
    onError: (error) => toast.error(getErrorMessage(error)),
  })
  const revoke = useMutation({
    mutationFn: ({ payment, note }: { payment: PaymentQueueRecord; note: string }) => ordersApi.revokePayment(payment.id, note),
    onSuccess: () => {
      toast.success('تایید پرداخت لغو شد')
      setRevoking(null)
      refresh()
    },
    onError: (error) => toast.error(getErrorMessage(error)),
  })

  const columns: Column<PaymentQueueRecord>[] = [
    {
      key: 'orderNumber',
      header: 'سفارش',
      primary: true,
      sortable: false,
      value: (p) => p.orderNumber,
      cell: (p) => (
        <Link to={`/orders/${p.orderId}`} onClick={(e) => e.stopPropagation()} className="font-bold text-primary hover:underline">
          #{formatNumber(p.orderNumber)}
        </Link>
      ),
    },
    { key: 'customerName', header: 'مشتری', sortable: false, value: (p) => p.customerName },
    { key: 'amount', header: 'مبلغ', value: (p) => formatRial(p.amount), cell: (p) => <span className="font-bold text-fg">{formatRial(p.amount)}</span> },
    { key: 'orderPayable', header: 'مبلغ سفارش', sortable: false, value: (p) => formatRial(p.orderPayable) },
    {
      key: 'method',
      header: 'روش',
      sortable: false,
      value: (p) => PAYMENT_METHOD_LABEL[p.method] + (p.kind === 'EXTRA' ? ' (مابه‌التفاوت)' : ''),
    },
    { key: 'referenceNo', header: 'شماره پیگیری', sortable: false, value: (p) => p.referenceNo ?? '—' },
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

  return (
    <>
      <PageHeader icon={Wallet} title="پرداخت‌ها" description="بررسی و تایید پرداخت‌های ثبت‌شده توسط خریداران؛ پس از تایید کامل، حواله به‌صورت خودکار صادر می‌شود" />
      <DataTable<PaymentQueueRecord>
        title="پرداخت‌ها"
        columns={columns}
        data={rows}
        rowKey={(p) => p.id}
        loading={query.isLoading}
        server={server}
        onRowClick={(p) => navigate(`/orders/${p.orderId}`)}
        searchPlaceholder="شماره سفارش، مشتری یا شماره پیگیری..."
        emptyIcon={Wallet}
        emptyTitle="پرداختی یافت نشد"
        emptyDescription="در این وضعیت پرداختی وجود ندارد."
        activeFilterCount={status ? 1 : 0}
        onClearFilters={() => setStatus('')}
        filters={<SearchableSelect label="وضعیت" size="compact" options={STATUS_FILTERS} value={status} onChange={setStatus} allLabel="همه" />}
        rowActions={(p) =>
          canReview && p.status === 'PENDING' ? (
            <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
              <Button size="sm" icon={<Check className="size-3.5" />} onClick={() => setApproving(p)}>
                تایید
              </Button>
              <Button size="sm" variant="secondary" icon={<X className="size-3.5" />} onClick={() => setRejecting(p)}>
                رد
              </Button>
            </div>
          ) : canReview && p.status === 'APPROVED' ? (
            <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
              <Button size="sm" variant="dangerSoft" icon={<X className="size-3.5" />} onClick={() => setRevoking(p)}>
                لغو تایید
              </Button>
            </div>
          ) : null
        }
      />
      <ConfirmDialog
        open={Boolean(approving)}
        title="تایید پرداخت"
        message={
          approving ? (
            <>
              پرداخت <strong className="text-fg">{formatRial(approving.amount)}</strong> برای سفارش <strong className="text-fg">#{formatNumber(approving.orderNumber)}</strong> تایید شود؟
            </>
          ) : null
        }
        confirmLabel="تایید پرداخت"
        danger={false}
        loading={approve.isPending}
        onCancel={() => setApproving(null)}
        onConfirm={() => approving && approve.mutate(approving)}
      />
      <ReasonModal
        open={Boolean(rejecting)}
        title="رد پرداخت"
        description={rejecting ? `سفارش #${formatNumber(rejecting.orderNumber)} · ${formatRial(rejecting.amount)}` : undefined}
        label="دلیل رد (برای خریدار پیامک می‌شود)"
        required
        danger
        confirmLabel="رد پرداخت"
        loading={reject.isPending}
        onClose={() => setRejecting(null)}
        onConfirm={(note) => rejecting && reject.mutate({ payment: rejecting, note })}
      />
      <ReasonModal
        open={Boolean(revoking)}
        title="لغو تایید پرداخت"
        description={revoking ? `سفارش #${formatNumber(revoking.orderNumber)} · ${formatRial(revoking.amount)}` : undefined}
        label="علت لغو تایید (برای خریدار پیامک می‌شود)"
        required
        danger
        confirmLabel="لغو تایید پرداخت"
        loading={revoke.isPending}
        onClose={() => setRevoking(null)}
        onConfirm={(note) => revoking && revoke.mutate({ payment: revoking, note })}
      />
    </>
  )
}
