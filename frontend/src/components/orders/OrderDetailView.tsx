import { useId, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import {
  ArrowRight,
  Ban,
  Banknote,
  CalendarDays,
  Check,
  ChevronDown,
  CircleDollarSign,
  ClipboardList,
  CreditCard,
  FileText,
  Globe,
  Hash,
  Hourglass,
  IdCard,
  ImageOff,
  Info,
  MoreHorizontal,
  Package,
  Pencil,
  Percent,
  Phone,
  Plus,
  Printer,
  Receipt,
  Scale,
  Wallet,
  ShieldCheck,
  StickyNote,
  Trash2,
  Truck,
  UserPlus,
  X,
} from 'lucide-react'
import { getErrorMessage } from '@/api/client'
import { ordersApi, portalOrdersApi } from '@/api/services'
import { Button } from '@/components/ui/Button'
import { Card, CardHeader } from '@/components/ui/Card'
import { Dropdown, MenuItem } from '@/components/ui/Dropdown'
import { ErrorState } from '@/components/ui/ErrorState'
import { Badge, PageSkeleton } from '@/components/ui/Feedback'
import { IconButton } from '@/components/ui/IconButton'
import { ConfirmDialog } from '@/components/ui/Modal'
import { useAuth } from '@/context/AuthContext'
import { queryKeys } from '@/hooks/queries'
import { formatMaskedCard } from '@/lib/card'
import { formatJalaliDateTime } from '@/lib/date'
import { formatKg, formatNumber, formatRial } from '@/lib/format'
import { rialWords } from '@/lib/moneyWords'
import { kgDiffWords, kgToTonWords } from '@/lib/weightWords'
import { buyerHint, DRIVER_STATUS_META, exactWeightKg, PAYMENT_METHOD_LABEL, PAYMENT_STATUS_META, weightDiffAbsKg, weightDiffers } from '@/lib/orders'
import { assetUrl, cn } from '@/lib/utils'
import type { OrderDetail, OrderDriverRecord, OrderItemRecord, OrderPaymentRecord, PaymentMethod } from '@/types'
import { CopyButton, ReasonModal } from './common'
import { AddDriverModal, EditOrderDriverModal } from './DriverModals'
import { ORDER_KEYS } from './keys'
import { FinalizeModal, NotesModal, RemittanceModal, WeighModal } from './OrderModals'
import { OrderStatusBadge, OrderStepper } from './OrderStepper'
import { OrderTimeline } from './OrderTimeline'
import { PaymentModal } from './PaymentModal'
import { ProductLink } from './ProductDetail'

type Modal =
  | { kind: 'pay' | 'driver' | 'finalize' | 'remittance' | 'notes' | 'release' | 'cancel' | 'complete' }
  | { kind: 'rejectPayment'; id: string }
  | { kind: 'revokePayment'; id: string }
  | { kind: 'editPayment'; payment: OrderPaymentRecord }
  | { kind: 'deletePayment'; payment: OrderPaymentRecord }
  | { kind: 'rejectDriver'; id: string }
  | { kind: 'removeDriver'; driver: OrderDriverRecord }
  | { kind: 'editDriver'; driver: OrderDriverRecord }
  | { kind: 'weigh'; item: OrderItemRecord }
  | null

const POST_LOADING = ['LOADING', 'AWAITING_SETTLEMENT', 'EXIT_ALLOWED']

export function OrderDetailView({ orderId, mode, backTo }: { orderId: string; mode: 'staff' | 'buyer'; backTo: string }) {
  const buyer = mode === 'buyer'
  const { can } = useAuth()
  const queryClient = useQueryClient()
  const [modal, setModal] = useState<Modal>(null)
  const close = () => setModal(null)

  const query = useQuery({
    queryKey: [...queryKeys.order, mode, orderId],
    queryFn: () => (buyer ? portalOrdersApi : ordersApi).get(orderId),
    // The status is changed from the other panel; never show a cached copy as if it were current.
    staleTime: 0,
    refetchOnMount: 'always',
    refetchOnWindowFocus: true,
  })

  const run = useMutation({
    mutationFn: ({ fn }: { fn: () => Promise<unknown>; message: string }) => fn(),
    onSuccess: (_, { message }) => {
      toast.success(message)
      for (const key of ORDER_KEYS) void queryClient.invalidateQueries({ queryKey: key })
      close()
    },
    onError: (error) => {
      toast.error(getErrorMessage(error))
      close()
    },
  })
  const act = (message: string, fn: () => Promise<unknown>) => run.mutate({ fn, message })

  if (query.isLoading) return <PageSkeleton />
  if (query.isError || !query.data) {
    return (
      <Card>
        <ErrorState error={query.error} onRetry={() => void query.refetch()} />
      </Card>
    )
  }

  const order = query.data
  const staff = !buyer
  const perm = (key: string) => staff && can(key)
  const status = order.status
  const preRemittance = status === 'AWAITING_PAYMENT' || status === 'PAYMENT_REVIEW'
  const finalized = order.finalizedAt !== null
  const canWeigh = perm('weighing.record') && POST_LOADING.includes(status)
  const canReviewPayments = perm('payments.review')
  const canReviewDrivers = perm('order-drivers.review')
  const hasLiveBuyerPayment = order.payments.some((p) => p.status !== 'REJECTED')

  // The buyer already paid everything that is due and only finance's approval is missing: no more payment is needed.
  const awaitingFinance =
    buyer && (status === 'AWAITING_SETTLEMENT' || preRemittance) && order.pendingPaid > 0 && order.balance - order.pendingPaid <= 0
  const canPay =
    status === 'AWAITING_SETTLEMENT' || preRemittance ? (buyer ? !awaitingFinance : perm('payments.create')) : false
  const canEditPayments = buyer || perm('payments.create')
  const payLabel =
    status === 'AWAITING_SETTLEMENT'
      ? `پرداخت مبلغ مانده${order.balance > 0 ? ` (${formatRial(Math.round(order.balance))})` : ''}`
      : 'پرداخت سفارش'
  // Before any payment the buyer may go back to the registration step and change the items.
  const canEditOrder = buyer && status === 'AWAITING_PAYMENT' && !hasLiveBuyerPayment
  // Drivers can still be managed (add / edit / delete) during loading and weighing.
  const canManageDrivers = ['REMITTANCE_ISSUED', 'LOADING'].includes(status) && (buyer || perm('order-drivers.create'))
  const canAddDriver = status === 'REMITTANCE_ISSUED' && canManageDrivers
  const canCancel = buyer
    ? status === 'AWAITING_PAYMENT' && !hasLiveBuyerPayment
    : perm('orders.cancel') && ['AWAITING_PAYMENT', 'PAYMENT_REVIEW', 'REMITTANCE_ISSUED'].includes(status)
  const needsRefinalize = finalized && Math.abs(order.weighingsTotalKg - (order.actualWeightKg ?? 0)) > 0.0009
  const canFinalize = perm('orders.finalize') && POST_LOADING.includes(status) && order.items.length > 0 && (!finalized || needsRefinalize)

  const hasActions =
    canPay ||
    canEditOrder ||
    canAddDriver ||
    canFinalize ||
    canCancel ||
    (perm('orders.release') && status === 'AWAITING_SETTLEMENT') ||
    (perm('orders.complete') && status === 'EXIT_ALLOWED')
  const canNote = (canReviewPayments || perm('orders.finalize')) && status !== 'COMPLETED'

  const print = (kind: 'proforma' | 'final') => `/print/orders/${order.id}/${kind}`

  // During the remittance / driver stage the drivers box goes above the items so a new driver is visible at once.
  const driversFirst = status === 'REMITTANCE_ISSUED'
  const hasDriver = order.drivers.some((d) => d.status !== 'REJECTED')
  const driversCard = (
    <DriversCard
      order={order}
      buyer={buyer}
      canReview={canReviewDrivers}
      canAdd={canManageDrivers}
      canEdit={canManageDrivers}
      busy={run.isPending}
      onAdd={() => setModal({ kind: 'driver' })}
      onEdit={(driver) => setModal({ kind: 'editDriver', driver })}
      onApprove={(id) => act('راننده تایید شد', () => ordersApi.approveDriver(id))}
      onReject={(id) => setModal({ kind: 'rejectDriver', id })}
      onRemove={(driver) => setModal({ kind: 'removeDriver', driver })}
    />
  )

  // During the payment step the payments box goes above the items so the buyer / finance sees it at once.
  const paymentsFirst = preRemittance
  const paymentsCard = (
    <PaymentsCard
      order={order}
      canReview={canReviewPayments}
      canEdit={canEditPayments}
      canPay={canPay}
      payLabel={status === 'AWAITING_SETTLEMENT' ? 'پرداخت مبلغ مانده' : 'پرداخت سفارش'}
      busy={run.isPending}
      onPay={() => setModal({ kind: 'pay' })}
      onApprove={(id) => act('پرداخت تایید شد', () => ordersApi.approvePayment(id))}
      onReject={(id) => setModal({ kind: 'rejectPayment', id })}
      onRevoke={(id) => setModal({ kind: 'revokePayment', id })}
      onEdit={(payment) => setModal({ kind: 'editPayment', payment })}
      onDelete={(payment) => setModal({ kind: 'deletePayment', payment })}
    />
  )

  return (
    <div className="space-y-5">
      {/* Header */}
      <Card className="relative overflow-hidden p-4 sm:p-5">
        <div className="pointer-events-none absolute -start-16 -top-20 size-56 rounded-full bg-primary/10 blur-3xl" aria-hidden />
        <div className="relative flex flex-wrap items-start gap-3">
          <Link
            to={backTo}
            aria-label="بازگشت به لیست سفارش‌ها"
            className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl border border-line bg-surface text-muted transition hover:border-primary hover:text-primary"
          >
            <ArrowRight className="size-[18px]" aria-hidden />
          </Link>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg font-extrabold text-fg sm:text-xl">سفارش شماره {formatNumber(order.number)}</h1>
              <OrderStatusBadge status={status} />
            </div>
            {staff && <p className="mt-1 text-[13px] font-medium text-fg">{order.customer.name}</p>}
            <div className="mt-2.5 flex flex-wrap items-center gap-2">
              <Badge tone="neutral" className="py-1">
                <CalendarDays className="size-3.5" aria-hidden />
                ثبت: {formatJalaliDateTime(order.createdAt)}
              </Badge>
              {order.remittanceNumber && (
                <Badge tone="primary" className="py-1">
                  <Hash className="size-3.5" aria-hidden />
                  شماره حواله: <span dir="ltr" className="font-bold tabular-nums">{order.remittanceNumber}</span>
                </Badge>
              )}
              <Badge tone="info" className="py-1">
                <Package className="size-3.5" aria-hidden />
                {formatNumber(order.items.length)} کالا · {formatNumber(order.items.reduce((s, i) => s + i.bundleCount, 0))} بسته
              </Badge>
              <Badge tone="success" className="py-1">
                <Banknote className="size-3.5" aria-hidden />
                {['LOADING', 'AWAITING_SETTLEMENT', 'EXIT_ALLOWED', 'COMPLETED'].includes(status) && order.finalPayable != null
                  ? `مبلغ نهایی: ${formatRial(order.finalPayable)}`
                  : `مبلغ پیش‌فاکتور: ${formatRial(order.payableAmount)}`}
              </Badge>
            </div>
          </div>
          {/* The one place for every button: the step's main action(s) first, everything else in the "more" menu.
              On mobile it takes its own full-width row under the title instead of squeezing it. */}
          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
              {staff && canPay && (
                <Button className="flex-1 sm:flex-none" icon={<CircleDollarSign className="size-4" />} onClick={() => setModal({ kind: 'pay' })}>
                  {payLabel}
                </Button>
              )}
              {canEditOrder && (
                <Link to={`/portal/orders/${order.id}/edit`} className="flex-1 sm:flex-none">
                  <Button variant="secondary" className="w-full" icon={<Pencil className="size-4" />}>
                    ویرایش
                  </Button>
                </Link>
              )}
              {buyer && !['EXIT_ALLOWED', 'COMPLETED'].includes(status) && (
                <Button
                  variant="outline"
                  className="flex-1 sm:flex-none"
                  icon={<Printer className="size-4" />}
                  onClick={() => window.open(print('proforma'), '_blank')}
                >
                  پیش‌فاکتور
                </Button>
              )}
              {buyer && (finalized || ['EXIT_ALLOWED', 'COMPLETED'].includes(status)) && (
                <Button
                  variant="outline"
                  className="flex-1 sm:flex-none"
                  icon={<FileText className="size-4" />}
                  onClick={() => window.open(print('final'), '_blank')}
                >
                  فاکتور نهایی
                </Button>
              )}
              {canAddDriver && (
                <Button className="flex-1 sm:flex-none" icon={<UserPlus className="size-4" />} onClick={() => setModal({ kind: 'driver' })}>
                  {hasDriver ? 'تعیین راننده بعدی' : 'تعیین راننده'}
                </Button>
              )}
              {canFinalize && (
                <Button className="flex-1 sm:flex-none" icon={<Scale className="size-4" />} onClick={() => setModal({ kind: 'finalize' })}>
                  {finalized ? 'تایید مجدد وزن نهایی' : 'تایید وزن نهایی کالاها'}
                </Button>
              )}
              {perm('orders.release') && status === 'AWAITING_SETTLEMENT' && (
                <Button variant="soft" className="flex-1 sm:flex-none" onClick={() => setModal({ kind: 'release' })}>
                  صدور مجوز خروج
                </Button>
              )}
              {perm('orders.complete') && status === 'EXIT_ALLOWED' && (
                <Button className="flex-1 sm:flex-none" icon={<Check className="size-4" />} onClick={() => setModal({ kind: 'complete' })}>
                  ثبت خروج بار و تکمیل
                </Button>
              )}
              {buyer ? (
                canCancel && (
                  <Button
                    variant="dangerSoft"
                    className="flex-1 sm:flex-none"
                    icon={<Ban className="size-4" />}
                    onClick={() => setModal({ kind: 'cancel' })}
                  >
                    لغو سفارش
                  </Button>
                )
              ) : (
                <Dropdown
                  anchor="left"
                  label="اسناد و سایر عملیات"
                  trigger={({ triggerProps }) => (
                    <Button variant="outline" icon={<MoreHorizontal className="size-4" />} {...triggerProps}>
                      بیشتر
                    </Button>
                  )}
                >
                  {({ close }) => (
                    <>
                      <MenuItem
                        icon={<Printer className="size-4" />}
                        onClick={() => {
                          close()
                          window.open(print('proforma'), '_blank')
                        }}
                      >
                        پیش‌فاکتور
                      </MenuItem>
                      {finalized && (
                        <MenuItem
                          icon={<FileText className="size-4" />}
                          onClick={() => {
                            close()
                            window.open(print('final'), '_blank')
                          }}
                        >
                          فاکتور نهایی
                        </MenuItem>
                      )}
                      {canNote && (
                        <MenuItem
                          icon={<StickyNote className="size-4" />}
                          onClick={() => {
                            close()
                            setModal({ kind: 'notes' })
                          }}
                        >
                          یادداشت مالی
                        </MenuItem>
                      )}
                      {canCancel && (
                        <>
                          <div className="my-1 border-t border-line" role="separator" />
                          <MenuItem
                            danger
                            icon={<Ban className="size-4" />}
                            onClick={() => {
                              close()
                              setModal({ kind: 'cancel' })
                            }}
                          >
                            لغو سفارش
                          </MenuItem>
                        </>
                      )}
                    </>
                  )}
                </Dropdown>
              )}
          </div>
        </div>
        <div className="relative mt-5">
          <OrderStepper status={status} />
        </div>
      </Card>

      {/* What now? */}
      {status !== 'CANCELED' && (
        <ActionBanner
          hint={buyer ? buyerHint(order) : undefined}
          order={order}
          hasActions={hasActions}
          awaitingFinance={awaitingFinance}
          onPay={
            buyer && canPay && (status === 'AWAITING_PAYMENT' || (status === 'AWAITING_SETTLEMENT' && order.balance > 0 && order.items.some(weightDiffers)))
              ? () => setModal({ kind: 'pay' })
              : undefined
          }
          payLabel={status === 'AWAITING_SETTLEMENT' ? 'پرداخت مبلغ مانده' : 'پرداخت سفارش'}
          onPrintFinal={
            buyer && (status === 'EXIT_ALLOWED' || status === 'COMPLETED')
              ? () => window.open(print('final'), '_blank')
              : undefined
          }
        />
      )}
      {needsRefinalize && staff && (
        <div role="alert" className="rounded-2xl border border-warning/40 bg-warning-soft px-4 py-3 text-sm text-warning-fg">
          مجموع وزن دقیق کالاها ({formatKg(order.weighingsTotalKg)}) با وزن نهایی تاییدشده ({formatKg(order.actualWeightKg)}) تفاوت دارد؛ وزن نهایی را دوباره تایید کنید.
        </div>
      )}

      <div className="grid gap-5 xl:grid-cols-3">
        <div className="space-y-5 xl:col-span-2">
          {driversFirst && driversCard}
          {paymentsFirst && paymentsCard}
          <ItemsCard
            order={order}
            mode={mode}
            canWeigh={canWeigh}
            canFinalize={staff && status === 'LOADING' && canFinalize}
            finalizeLabel={finalized ? 'تایید مجدد وزن نهایی' : 'تایید وزن نهایی کالاها'}
            busy={run.isPending}
            onWeigh={(item) => setModal({ kind: 'weigh', item })}
            onUnweigh={(item) => act('وزن حذف شد', () => ordersApi.removeWeighing(order.id, item.id))}
            onFinalize={() => setModal({ kind: 'finalize' })}
          />
          {!paymentsFirst && paymentsCard}
          {!driversFirst && driversCard}
        </div>

        <div className="space-y-5">
          <SummaryCard
            order={order}
            staff={staff}
            canEditRemittance={perm('orders.remittance')}
            onEditRemittance={() => setModal({ kind: 'remittance' })}
            canPay={canPay}
            onPay={() => setModal({ kind: 'pay' })}
            onProforma={() => window.open(print('proforma'), '_blank')}
          />
          {(order.loadingFeeNote || (staff && order.financeNote)) && (
            <Card>
              <CardHeader title="یادداشت‌ها" icon={<StickyNote className="size-[18px]" />} />
              <div className="space-y-3 p-4 text-sm leading-7">
                {order.loadingFeeNote && (
                  <div>
                    <p className="text-xs font-bold text-muted">هزینه بارگیری</p>
                    <p className="text-fg">{order.loadingFeeNote}</p>
                  </div>
                )}
                {staff && order.financeNote && (
                  <div>
                    <p className="text-xs font-bold text-muted">یادداشت داخلی مالی</p>
                    <p className="text-fg">{order.financeNote}</p>
                  </div>
                )}
              </div>
            </Card>
          )}
          {order.buyerNote && (
            <Card className="p-4 text-sm">
              <p className="mb-1 text-xs font-bold text-muted">توضیحات خریدار</p>
              <p className="leading-7 text-fg">{order.buyerNote}</p>
            </Card>
          )}
          <TimelineCard events={order.events} />
        </div>
      </div>

      {/* Dialogs */}
      <PaymentModal open={modal?.kind === 'pay'} onClose={close} order={order} mode={mode} canApprove={canReviewPayments} />
      <PaymentModal
        open={modal?.kind === 'editPayment'}
        onClose={close}
        order={order}
        mode={mode}
        payment={modal?.kind === 'editPayment' ? modal.payment : null}
      />
      <AddDriverModal open={modal?.kind === 'driver'} onClose={close} order={order} mode={mode} />
      <EditOrderDriverModal
        open={modal?.kind === 'editDriver'}
        onClose={close}
        order={order}
        mode={mode}
        driver={modal?.kind === 'editDriver' ? modal.driver : null}
      />
      <FinalizeModal open={modal?.kind === 'finalize'} onClose={close} order={order} />
      <RemittanceModal open={modal?.kind === 'remittance'} onClose={close} order={order} />
      <NotesModal open={modal?.kind === 'notes'} onClose={close} order={order} />
      <WeighModal open={modal?.kind === 'weigh'} onClose={close} order={order} item={modal?.kind === 'weigh' ? modal.item : null} />

      <ReasonModal
        open={modal?.kind === 'rejectPayment'}
        onClose={close}
        title="عدم تایید پرداخت"
        description="علت برای خریدار پیامک می‌شود"
        label="علت عدم تایید"
        required
        danger
        confirmLabel="عدم تایید پرداخت"
        loading={run.isPending}
        onConfirm={(note) => modal?.kind === 'rejectPayment' && act('پرداخت رد شد', () => ordersApi.rejectPayment(modal.id, note))}
      />
      <ReasonModal
        open={modal?.kind === 'revokePayment'}
        onClose={close}
        title="لغو تایید پرداخت"
        description="پرداخت دوباره به وضعیت تاییدنشده برمی‌گردد و علت برای خریدار پیامک می‌شود"
        label="علت لغو تایید"
        required
        danger
        confirmLabel="لغو تایید پرداخت"
        loading={run.isPending}
        onConfirm={(note) => modal?.kind === 'revokePayment' && act('تایید پرداخت لغو شد', () => ordersApi.revokePayment(modal.id, note))}
      />
      <ReasonModal
        open={modal?.kind === 'rejectDriver'}
        onClose={close}
        title="رد راننده"
        description="علت برای خریدار پیامک می‌شود"
        label="علت رد"
        required
        danger
        confirmLabel="رد راننده"
        loading={run.isPending}
        onConfirm={(note) => modal?.kind === 'rejectDriver' && act('راننده رد شد', () => ordersApi.rejectDriver(modal.id, note))}
      />
      <ReasonModal
        open={modal?.kind === 'release'}
        onClose={close}
        title="صدور مجوز خروج با مانده بدهی"
        description={`مانده ${formatRial(Math.max(order.balance, 0))} به‌عنوان بدهی در حساب مشتری ثبت می‌شود`}
        label="علت صدور مجوز"
        required
        confirmLabel="صدور مجوز خروج"
        loading={run.isPending}
        onConfirm={(note) => act('مجوز خروج صادر شد', () => ordersApi.releaseExit(order.id, note))}
      />
      <ReasonModal
        open={modal?.kind === 'cancel'}
        onClose={close}
        title="لغو سفارش"
        description={order.approvedPaid > 0 ? 'مبلغ پرداخت‌شده به‌عنوان اعتبار به حساب مشتری برمی‌گردد' : undefined}
        label="علت لغو"
        confirmLabel="لغو سفارش"
        danger
        loading={run.isPending}
        onConfirm={(note) => act('سفارش لغو شد', () => (buyer ? portalOrdersApi : ordersApi).cancel(order.id, note || undefined))}
      />
      <ConfirmDialog
        open={modal?.kind === 'complete'}
        title="تکمیل سفارش"
        message="خروج بار انجام شد و سفارش بسته شود؟"
        confirmLabel="تکمیل سفارش"
        danger={false}
        loading={run.isPending}
        onCancel={close}
        onConfirm={() => act('سفارش تکمیل شد', () => ordersApi.complete(order.id))}
      />
      <ConfirmDialog
        open={modal?.kind === 'deletePayment'}
        title="حذف پرداخت"
        message={
          <>
            پرداخت <strong className="text-fg">{modal?.kind === 'deletePayment' ? formatRial(modal.payment.amount) : ''}</strong> حذف شود؟ این کار قابل بازگشت نیست.
          </>
        }
        confirmLabel="حذف پرداخت"
        loading={run.isPending}
        onCancel={close}
        onConfirm={() =>
          modal?.kind === 'deletePayment' && act('پرداخت حذف شد', () => (buyer ? portalOrdersApi : ordersApi).removePayment(order.id, modal.payment.id))
        }
      />
      <ConfirmDialog
        open={modal?.kind === 'removeDriver'}
        title="حذف راننده"
        message={
          <>
            راننده <strong className="text-fg">{modal?.kind === 'removeDriver' ? modal.driver.name : ''}</strong> از این سفارش حذف شود؟
          </>
        }
        loading={run.isPending}
        onCancel={close}
        onConfirm={() => modal?.kind === 'removeDriver' && act('راننده حذف شد', () => (buyer ? portalOrdersApi : ordersApi).removeDriver(order.id, modal.driver.id))}
      />
    </div>
  )
}

/** Collapsible order history: closed by default, opens when the title is clicked. */
function TimelineCard({ events }: { events: OrderDetail['events'] }) {
  const [open, setOpen] = useState(false)
  const panelId = useId()
  return (
    <Card className="overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls={panelId}
        className={cn('flex w-full cursor-pointer items-center gap-3 px-5 py-4 text-start transition hover:bg-surface-2', open && 'border-b border-line')}
      >
        <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary">
          <ClipboardList className="size-[18px]" aria-hidden />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-bold text-fg">روند سفارش</span>
          <span className="block text-xs text-muted">
            {open ? 'هر رویداد برای خریدار پیامک می‌شود' : `${formatNumber(events.length)} رویداد · برای مشاهده کلیک کنید`}
          </span>
        </span>
        <ChevronDown className={cn('size-5 shrink-0 text-muted transition-transform duration-200', open && 'rotate-180 text-primary')} aria-hidden />
      </button>
      {open && (
        <div id={panelId} className="p-4 sm:p-5">
          <OrderTimeline events={events} />
        </div>
      )}
    </Card>
  )
}

function ActionBanner({
  hint,
  order,
  hasActions,
  awaitingFinance,
  onPay,
  payLabel = 'پرداخت سفارش',
  onPrintFinal,
}: {
  hint?: string
  order: OrderDetail
  hasActions: boolean
  awaitingFinance: boolean
  /** When set, a pay button is shown next to the hint. */
  onPay?: () => void
  payLabel?: string
  onPrintFinal?: () => void
}) {
  const expiry = order.priceExpiresAt && ['AWAITING_PAYMENT', 'PAYMENT_REVIEW'].includes(order.status)
  // Fully paid, waiting for finance: a friendly confirmation instead of the "pay" button.
  if (awaitingFinance && !hasActions) {
    const next = order.status === 'AWAITING_SETTLEMENT' ? 'مجوز خروج صادر' : 'حواله شما صادر'
    return (
      <div role="status" className="relative overflow-hidden rounded-2xl border border-success/30 bg-success-soft p-4 sm:p-5">
        <div className="pointer-events-none absolute -end-12 -top-16 size-44 rounded-full bg-success/15 blur-3xl" aria-hidden />
        <div className="relative flex items-start gap-4">
          <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-success/15 text-success-fg ring-8 ring-success/10">
            <ShieldCheck className="size-6" aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="text-[15px] font-extrabold text-success-fg">پرداخت شما با موفقیت انجام شد</h2>
            <p className="mt-1 text-sm leading-7 text-success-fg/90">
              مبلغ سفارش به‌طور کامل پرداخت شده است. لطفاً منتظر بمانید تا واحد مالی پرداخت شما را بررسی و تایید کند؛ بلافاصله پس از تایید، {next} می‌شود و از طریق پیامک به شما اطلاع می‌دهیم.
            </p>
            <span className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-surface/70 px-3 py-1 text-xs font-bold text-success-fg">
              <Hourglass className="size-3.5 animate-pulse" aria-hidden />
              در انتظار تایید واحد مالی
            </span>
          </div>
        </div>
      </div>
    )
  }
  // The buttons live in the header; this box only tells the user what the next step is.
  if (!hint && !expiry) return null
  const done = !hasActions && ['LOADING', 'EXIT_ALLOWED', 'COMPLETED'].includes(order.status)
  const tone = done
    ? { box: 'border-success/30 bg-success-soft text-success-fg', icon: 'bg-success/15' }
    : hasActions
      ? { box: 'border-primary/25 bg-primary-soft/40 text-fg', icon: 'bg-primary/15 text-primary' }
      : { box: 'border-info/30 bg-info-soft text-info-fg', icon: 'bg-info/15' }
  return (
    <div role="status" className={cn('flex items-start gap-3 rounded-2xl border px-4 py-3.5 text-sm font-medium leading-7', tone.box)}>
      <span className={cn('mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full', tone.icon)}>
        {done ? <Check className="size-4" aria-hidden /> : <Info className="size-4" aria-hidden />}
      </span>
      <div className="min-w-0 flex-1">
        {(hint || onPay) && (
          <div className="flex flex-wrap items-center gap-3">
            {hint && <p className="min-w-0 flex-1">{hint}</p>}
            {onPay && (
              <Button size="sm" className="shrink-0" icon={<CircleDollarSign className="size-4" />} onClick={onPay}>
                {payLabel}
              </Button>
            )}
            {onPrintFinal && (
              <Button size="sm" variant="outline" className="shrink-0" icon={<Printer className="size-4" />} onClick={onPrintFinal}>
                چاپ فاکتور نهایی
              </Button>
            )}
          </div>
        )}
        {expiry && (
          <p className={cn('text-[13px]', order.isPriceExpired ? 'font-medium text-warning-fg' : 'text-muted')}>
            {order.isPriceExpired ? 'مهلت قیمت پیش‌فاکتور گذشته است؛ مبلغ نهایی را با واحد فروش هماهنگ کنید.' : `قیمت‌ها تا ${formatJalaliDateTime(order.priceExpiresAt)} معتبر است.`}
          </p>
        )}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------- items

function WeighActions({
  item,
  busy,
  canUnweigh,
  onWeigh,
  onUnweigh,
}: {
  item: OrderItemRecord
  busy: boolean
  canUnweigh: boolean
  onWeigh: (item: OrderItemRecord) => void
  onUnweigh: (item: OrderItemRecord) => void
}) {
  return item.weighing ? (
    <span className="flex items-center gap-1">
      <Button size="sm" variant="ghost" icon={<Pencil className="size-4" />} disabled={busy} onClick={() => onWeigh(item)}>
        اصلاح
      </Button>
      <IconButton label="حذف وزن" tone="danger" disabled={busy || !canUnweigh} onClick={() => onUnweigh(item)}>
        <Trash2 className="size-4" />
      </IconButton>
    </span>
  ) : (
    <Button size="sm" variant="secondary" icon={<Pencil className="size-4" />} disabled={busy} onClick={() => onWeigh(item)}>
      اصلاح وزن
    </Button>
  )
}

/** Product picture (the product logo) with a neutral placeholder when none was uploaded. */
function ProductThumb({ url, name, className }: { url: string | null; name: string; className?: string }) {
  const src = assetUrl(url)
  return src ? (
    <img src={src} alt={name} loading="lazy" className={cn('shrink-0 rounded-xl border border-line bg-surface-2 object-cover', className)} />
  ) : (
    <span className={cn('flex shrink-0 items-center justify-center rounded-xl border border-line bg-surface-2 text-muted', className)} aria-hidden>
      <ImageOff className="size-5" />
    </span>
  )
}

/** Weight number with the unit «کیلوگرم» beside it, plus the ton equivalent from 1 ton up. */
function WeightKg({ value, className }: { value: number | null | undefined; className?: string }) {
  if (value === null || value === undefined) return <span className={className}>—</span>
  const tons = kgToTonWords(value)
  return (
    <span className={cn('inline-flex flex-col items-center justify-end gap-0.5 text-center', className)}>
      <span className="tabular-nums leading-5">
        {value.toLocaleString('fa-IR', { maximumFractionDigits: 3 })} کیلوگرم
      </span>
      {tons && <span className="text-[11px] font-normal leading-4 text-muted">{tons}</span>}
    </span>
  )
}

/** Small badge under the exact weight when it differs from the approximate weight. */
function WeightDiffBadge({ item }: { item: OrderItemRecord }) {
  if (!weightDiffers(item)) return null
  return (
    <Badge tone="warning" className="weight-diff-badge mt-1 px-2 py-0 text-[11px] font-normal">
      {weightDiffAbsKg(item).toLocaleString('fa-IR', { maximumFractionDigits: 3 })}
      <span className="text-[10px] font-normal">کیلوگرم</span>
      اختلاف
    </Badge>
  )
}

function ItemsCard({
  order,
  mode,
  canWeigh,
  canFinalize,
  finalizeLabel,
  busy,
  onWeigh,
  onUnweigh,
  onFinalize,
}: {
  order: OrderDetail
  mode: 'staff' | 'buyer'
  canWeigh: boolean
  canFinalize: boolean
  finalizeLabel: string
  busy: boolean
  onWeigh: (item: OrderItemRecord) => void
  onUnweigh: (item: OrderItemRecord) => void
  onFinalize: () => void
}) {
  const finalized = order.finalizedAt !== null
  const weighedCount = order.items.filter((i) => i.weighing).length
  // From the loading stage on, every line already has an exact weight (equal to the approximate one until corrected).
  const showExact = POST_LOADING.includes(order.status) || weighedCount > 0
  const canUnweigh = order.status !== 'EXIT_ALLOWED'
  const bundleTotal = order.items.reduce((s, i) => s + i.bundleCount, 0)
  const approxTotal = order.items.reduce((s, i) => s + i.approxAmount, 0)
  const finalTotal = order.items.reduce((s, i) => s + (i.finalAmount ?? 0), 0)
  const ticket = (item: OrderItemRecord) =>
    item.weighing?.ticketUrl ? (
      <a href={assetUrl(item.weighing.ticketUrl) ?? '#'} target="_blank" rel="noreferrer" className="text-xs font-medium text-primary hover:underline">
        قبض باسکول
      </a>
    ) : null
  return (
    <Card className="@container">
      <CardHeader
        title="اقلام سفارش"
        description={`${formatNumber(order.items.length)} ردیف · ${formatNumber(bundleTotal)} بسته${
          weighedCount > 0 ? ` · وزن ${formatNumber(weighedCount)} کالا در باسکول ثبت شده` : ''
        }`}
        icon={<Receipt className="size-[18px]" />}
        action={
          canFinalize && (
            <Button size="sm" icon={<Scale className="size-4" />} disabled={busy} onClick={onFinalize}>
              {finalizeLabel}
            </Button>
          )
        }
      />
      {/* Phones: cards */}
      <ul className="space-y-3 p-3 @2xl:hidden">
        {order.items.map((item) => (
          <li
            key={item.id}
            className="space-y-2.5 rounded-xl border border-line bg-surface p-3 transition hover:shadow-card"
          >
            <div className="flex items-center gap-3">
              <ProductThumb url={item.productLogoUrl} name={item.productName} className="size-16" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold leading-6 text-fg">
                  <ProductLink productId={item.productId} name={item.productName} mode={mode} />
                </p>
                <Badge tone="info" className="mt-1">
                  <Package className="size-3.5" aria-hidden />
                  {formatNumber(item.bundleCount)} بسته
                </Badge>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-x-4 gap-y-1 rounded-lg bg-surface-2/70 px-3 py-2 text-[13px]">
              <span className="text-muted">تعداد بسته</span>
              <span className="text-end text-fg">{formatNumber(item.bundleCount)}</span>
              <span className="text-muted">قیمت هر کیلو</span>
              <span className="text-end text-fg">{formatRial(item.pricePerKg)}</span>
              <span className="text-muted">وزن تقریبی</span>
              <span className="flex items-end justify-center text-fg">
                <WeightKg value={item.approxWeightKg} />
              </span>
              <span className="text-muted">مبلغ تقریبی</span>
              <span className="text-end font-medium text-fg">{formatRial(item.approxAmount)}</span>
              {showExact && (
                <>
                  <span className="text-muted">وزن دقیق</span>
                  <span className="flex flex-col items-center justify-end">
                    <span className="font-bold text-fg">
                      <WeightKg value={exactWeightKg(item)} />
                    </span>
                    <WeightDiffBadge item={item} />
                  </span>
                </>
              )}
              {finalized && (
                <>
                  <span className="text-muted">مبلغ نهایی</span>
                  <span className="text-end font-bold text-primary">{formatRial(item.finalAmount)}</span>
                </>
              )}
            </div>
            {(canWeigh || item.weighing?.ticketUrl) && (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                {canWeigh && <WeighActions item={item} busy={busy} canUnweigh={canUnweigh} onWeigh={onWeigh} onUnweigh={onUnweigh} />}
                {ticket(item)}
              </div>
            )}
          </li>
        ))}
        <li className="flex items-center justify-between gap-3 rounded-xl bg-primary-soft px-4 py-3 text-sm font-bold text-primary">
          <span>جمع مبلغ تقریبی</span>
          <span>{formatRial(approxTotal)}</span>
        </li>
        {finalized && (
          <li className="flex items-center justify-between gap-3 rounded-xl bg-success-soft px-4 py-3 text-sm font-bold text-success-fg">
            <span>جمع مبلغ نهایی</span>
            <span>{formatRial(finalTotal)}</span>
          </li>
        )}
      </ul>
      {/* Tablets / desktops: table */}
      <div className="hidden overflow-x-auto @2xl:block">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-line bg-surface-2 text-xs text-muted">
              <th className="px-4 py-2.5 text-start font-medium">کالا</th>
              <th className="px-3 py-2.5 text-center font-medium">بسته</th>
              <th className="px-3 py-2.5 text-end font-medium">قیمت هر کیلو</th>
              <th className="px-3 py-2.5 text-center font-medium">وزن تقریبی</th>
              <th className="px-3 py-2.5 text-end font-medium">مبلغ تقریبی</th>
              {showExact && <th className="px-3 py-2.5 text-center font-medium">وزن دقیق</th>}
              {finalized && <th className="px-3 py-2.5 text-end font-medium">مبلغ نهایی</th>}
              {canWeigh && <th className="px-4 py-2.5 text-end font-medium">توزین</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {order.items.map((item) => (
              <tr key={item.id}>
                <td className="px-4 py-3 font-medium text-fg">
                  <div className="flex items-center gap-3">
                    <ProductThumb url={item.productLogoUrl} name={item.productName} className="size-14" />
                    <ProductLink productId={item.productId} name={item.productName} mode={mode} />
                  </div>
                </td>
                <td className="px-3 py-3 text-center">
                  <Badge tone="info">{formatNumber(item.bundleCount)}</Badge>
                </td>
                <td className="px-3 py-3 text-end">{formatNumber(item.pricePerKg)}</td>
                <td className="px-3 py-3 text-center align-bottom">
                  <WeightKg value={item.approxWeightKg} />
                </td>
                <td className="px-3 py-3 text-end">{formatNumber(item.approxAmount)}</td>
                {showExact && (
                  <td className="px-3 py-3 text-center align-bottom">
                    <div className="flex flex-col items-center justify-end">
                      <span className="font-bold">
                        <WeightKg value={exactWeightKg(item)} />
                      </span>
                      <WeightDiffBadge item={item} />
                    </div>
                    {item.weighing?.ticketUrl && <div>{ticket(item)}</div>}
                  </td>
                )}
                {finalized && <td className="px-3 py-3 text-end font-bold text-primary">{formatNumber(item.finalAmount)}</td>}
                {canWeigh && (
                  <td className="px-4 py-3">
                    <div className="flex justify-end">
                      <WeighActions item={item} busy={busy} canUnweigh={canUnweigh} onWeigh={onWeigh} onUnweigh={onUnweigh} />
                    </div>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t border-line bg-primary-soft/60 font-bold text-fg">
              <td className="px-4 py-3">جمع</td>
              <td className="px-3 py-3 text-center">{formatNumber(bundleTotal)}</td>
              <td className="px-3 py-3" />
              <td className="px-3 py-3 text-center align-bottom">
                <WeightKg value={order.approxWeightKg} />
              </td>
              <td className="px-3 py-3 text-end text-primary">{formatNumber(approxTotal)}</td>
              {showExact && (
                <td className="px-3 py-3 text-center align-bottom">
                  <WeightKg value={order.weighingsTotalKg} />
                </td>
              )}
              {finalized && <td className="px-3 py-3 text-end text-primary">{formatNumber(finalTotal)}</td>}
              {canWeigh && <td className="px-4 py-3" />}
            </tr>
          </tfoot>
        </table>
      </div>
    </Card>
  )
}

// ---------------------------------------------------------------- payments

const PAYMENT_METHOD_ICON: Record<PaymentMethod, typeof Receipt> = {
  RECEIPT: Receipt,
  GATEWAY: Globe,
  CREDIT: CreditCard,
  CASH_CHEQUE: Banknote,
}

const PAYMENT_TONE_BOX: Record<string, string> = {
  success: 'bg-success-soft text-success-fg',
  warning: 'bg-warning-soft text-warning-fg',
  danger: 'bg-danger-soft text-danger-fg',
}

const PAYMENT_TONE_BAR: Record<string, string> = {
  success: 'bg-success',
  warning: 'bg-warning',
  danger: 'bg-danger',
}

function PaymentsCard({
  order,
  canReview,
  canEdit,
  canPay,
  payLabel,
  busy,
  onPay,
  onApprove,
  onReject,
  onRevoke,
  onEdit,
  onDelete,
}: {
  order: OrderDetail
  canReview: boolean
  canEdit: boolean
  canPay: boolean
  payLabel: string
  busy: boolean
  onPay: () => void
  onApprove: (id: string) => void
  onReject: (id: string) => void
  onRevoke: (id: string) => void
  onEdit: (payment: OrderPaymentRecord) => void
  onDelete: (payment: OrderPaymentRecord) => void
}) {
  return (
    <Card className="overflow-hidden">
      <CardHeader
        title="پرداخت‌ها"
        description={order.payments.length ? `${formatNumber(order.payments.length)} پرداخت ثبت شده` : undefined}
        icon={<CircleDollarSign className="size-[18px]" />}
        action={
          canPay && (
            <Button size="sm" icon={<Plus className="size-4" />} disabled={busy} onClick={onPay}>
              {payLabel}
            </Button>
          )
        }
      />
      {order.payments.length === 0 ? (
        <div className="flex flex-col items-center gap-2 px-5 py-10 text-center">
          <span className="flex size-12 items-center justify-center rounded-2xl bg-surface-2 text-muted">
            <CircleDollarSign className="size-6" aria-hidden />
          </span>
          <p className="text-sm font-medium text-fg">هنوز پرداختی ثبت نشده است</p>
          <p className="text-xs text-muted">پس از ثبت، پرداخت‌ها و وضعیت بررسی آن‌ها در همین بخش نمایش داده می‌شود.</p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-3 divide-x divide-line border-b border-line bg-surface-2/60 text-center">
            <PaymentStat label="تاییدشده" value={formatRial(order.approvedPaid)} words={rialWords(order.approvedPaid)} tone="text-success-fg" />
            <PaymentStat label="در انتظار تایید" value={formatRial(order.pendingPaid)} words={rialWords(order.pendingPaid)} tone="text-warning-fg" />
            <PaymentStat
              label={order.balance < 0 ? 'اضافه‌پرداخت' : 'مانده'}
              value={order.balance === 0 ? 'تسویه' : formatRial(Math.abs(Math.round(order.balance)))}
              words={order.balance === 0 ? '' : rialWords(Math.abs(Math.round(order.balance)))}
              tone={order.balance > 0 ? 'text-danger-fg' : 'text-success-fg'}
            />
          </div>
          <ul className="space-y-3 p-3 sm:p-4">
            {order.payments.map((payment) => {
              const meta = PAYMENT_STATUS_META[payment.status]
              const MethodIcon = PAYMENT_METHOD_ICON[payment.method]
              const pending = payment.status === 'PENDING'
              const editable = pending && canEdit && payment.method !== 'GATEWAY' && payment.method !== 'CREDIT'
              const reviewable = pending && canReview
              const revocable = payment.status === 'APPROVED' && canReview && !['COMPLETED', 'CANCELED'].includes(order.status)
              const details = [
                payment.referenceNo ? { label: 'شماره پیگیری', value: payment.referenceNo, ltr: true } : null,
                payment.cardPan ? { label: 'شماره کارت', value: formatMaskedCard(payment.cardPan), ltr: true } : null,
                payment.paidAt ? { label: 'تاریخ پرداخت', value: formatJalaliDateTime(payment.paidAt), ltr: false } : null,
              ].filter((d) => d !== null)
              return (
                <li key={payment.id} className="relative overflow-hidden rounded-xl border border-line bg-surface transition hover:shadow-card">
                  <span className={cn('absolute inset-y-0 start-0 w-1', PAYMENT_TONE_BAR[meta.tone] ?? 'bg-line')} aria-hidden />
                  <div className="flex flex-wrap items-start gap-3 py-3.5 ps-5 pe-4">
                    <span className={cn('flex size-11 shrink-0 items-center justify-center rounded-xl', PAYMENT_TONE_BOX[meta.tone] ?? 'bg-surface-2 text-muted')}>
                      <MethodIcon className="size-5" aria-hidden />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-base font-extrabold text-fg">{formatRial(payment.amount)}</span>
                        <Badge tone={meta.tone} dot>
                          {meta.title}
                        </Badge>
                        {payment.kind === 'EXTRA' && <Badge tone="info">پرداخت مانده</Badge>}
                      </div>
                      <p className="mt-0.5 text-xs text-muted">
                        {PAYMENT_METHOD_LABEL[payment.method]} · ثبت: {formatJalaliDateTime(payment.createdAt)}
                      </p>
                    </div>
                    {payment.receiptUrl && (
                      <a href={assetUrl(payment.receiptUrl) ?? '#'} target="_blank" rel="noreferrer" aria-label="مشاهده تصویر فیش" className="shrink-0">
                        <img src={assetUrl(payment.receiptUrl) ?? ''} alt="فیش پرداخت" className="size-14 rounded-lg border border-line object-cover transition hover:border-primary" />
                      </a>
                    )}
                  </div>

                  {(details.length > 0 || payment.description) && (
                    <div className="space-y-2 border-t border-dashed border-line py-3 ps-5 pe-4">
                      {details.length > 0 && (
                        <dl className="grid gap-x-4 gap-y-2 text-[13px] sm:grid-cols-2">
                          {details.map((d) => (
                            <div key={d.label} className="flex items-center justify-between gap-3">
                              <dt className="text-muted">{d.label}</dt>
                              <dd dir={d.ltr ? 'ltr' : undefined} className="font-medium tabular-nums text-fg">
                                {d.value}
                              </dd>
                            </div>
                          ))}
                        </dl>
                      )}
                      {payment.description && <p className="text-[13px] leading-6 text-fg">{payment.description}</p>}
                    </div>
                  )}

                  {payment.reviewNote && (
                    <p className="mb-3 me-4 ms-5 flex items-start gap-2 rounded-lg bg-danger-soft px-3 py-2 text-[13px] leading-6 text-danger-fg">
                      <Info className="mt-1 size-3.5 shrink-0" aria-hidden />
                      <span>علت: {payment.reviewNote}</span>
                    </p>
                  )}

                  {(reviewable || revocable || editable) && (
                    <div className="flex flex-wrap items-center gap-2 border-t border-line bg-surface-2/50 py-2.5 ps-5 pe-4">
                      {reviewable && (
                        <>
                          <Button size="sm" icon={<Check className="size-4" />} disabled={busy} onClick={() => onApprove(payment.id)}>
                            تایید
                          </Button>
                          <Button size="sm" variant="dangerSoft" icon={<X className="size-4" />} disabled={busy} onClick={() => onReject(payment.id)}>
                            رد
                          </Button>
                        </>
                      )}
                      {revocable && (
                        <Button size="sm" variant="dangerSoft" icon={<X className="size-4" />} disabled={busy} onClick={() => onRevoke(payment.id)}>
                          لغو تایید
                        </Button>
                      )}
                      {editable && (
                        <span className="ms-auto flex items-center gap-1">
                          <Button size="sm" variant="ghost" icon={<Pencil className="size-4" />} disabled={busy} onClick={() => onEdit(payment)}>
                            ویرایش
                          </Button>
                          <IconButton label="حذف پرداخت" tone="danger" disabled={busy} onClick={() => onDelete(payment)}>
                            <Trash2 className="size-4" />
                          </IconButton>
                        </span>
                      )}
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        </>
      )}
    </Card>
  )
}

function PaymentStat({ label, value, words, tone }: { label: string; value: string; words?: string; tone: string }) {
  return (
    <div className="px-2 py-3">
      <p className="text-[11px] text-muted">{label}</p>
      <p className={cn('mt-0.5 text-[13px] font-bold sm:text-sm', tone)}>{value}</p>
      {words && <p className="mt-0.5 text-[10px] leading-4 text-muted">{words}</p>}
    </div>
  )
}

// ---------------------------------------------------------------- drivers

function DriversCard({
  order,
  buyer,
  canReview,
  canAdd,
  canEdit,
  busy,
  onAdd,
  onEdit,
  onApprove,
  onReject,
  onRemove,
}: {
  order: OrderDetail
  buyer: boolean
  canReview: boolean
  canAdd: boolean
  canEdit: boolean
  busy: boolean
  onAdd: () => void
  onEdit: (driver: OrderDriverRecord) => void
  onApprove: (id: string) => void
  onReject: (id: string) => void
  onRemove: (driver: OrderDriverRecord) => void
}) {
  const hasDriver = order.drivers.some((d) => d.status !== 'REJECTED')
  return (
    <Card className="@container">
      <CardHeader
        title="رانندگان"
        description={
          order.drivers.length
            ? `${formatNumber(order.drivers.length)} راننده`
            : 'پس از تایید راننده، بارگیری و توزین کالاها آغاز می‌شود'
        }
        icon={<Truck className="size-[18px]" />}
        action={
          canAdd && (
            <Button size="sm" icon={<Plus className="size-4" />} disabled={busy} onClick={onAdd}>
              {hasDriver ? 'ثبت راننده جدید' : 'تعیین راننده'}
            </Button>
          )
        }
      />
      {order.drivers.length === 0 ? (
        <p className="px-5 py-8 text-center text-sm text-muted">
          {order.remittanceNumber ? 'هنوز راننده‌ای تعیین نشده است.' : 'پس از صدور حواله می‌توانید راننده تعیین کنید.'}
        </p>
      ) : (
        <ul className="grid gap-3 p-3 sm:p-4 @3xl:grid-cols-2">
          {order.drivers.map((driver) => {
            const meta = DRIVER_STATUS_META[driver.status]
            const removable = buyer ? canEdit : canReview
            const details = [
              { icon: Hash, label: 'پلاک', value: driver.plate, ltr: false },
              { icon: Phone, label: 'تلفن', value: driver.phone, ltr: true },
              driver.vehicleType ? { icon: Truck, label: 'نوع خودرو', value: driver.vehicleType, ltr: false } : null,
              driver.nationalId ? { icon: IdCard, label: 'کد ملی', value: driver.nationalId, ltr: true } : null,
            ].filter((d) => d !== null)
            return (
              <li key={driver.id} className="relative flex flex-col overflow-hidden rounded-xl border border-line bg-surface transition hover:shadow-card">
                <span className={cn('absolute inset-y-0 start-0 w-1', PAYMENT_TONE_BAR[meta.tone] ?? 'bg-line')} aria-hidden />
                <div className="flex items-start gap-3 py-3.5 ps-5 pe-3">
                  <span className={cn('flex size-11 shrink-0 items-center justify-center rounded-xl', PAYMENT_TONE_BOX[meta.tone] ?? 'bg-primary-soft text-primary')}>
                    <Truck className="size-5" aria-hidden />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold text-fg">{driver.name}</p>
                    <Badge tone={meta.tone} dot className="mt-1">
                      {meta.title}
                    </Badge>
                  </div>
                  <div className="flex items-center gap-1">
                    {canEdit && (
                      <IconButton label="ویرایش راننده" disabled={busy} onClick={() => onEdit(driver)}>
                        <Pencil className="size-[18px]" />
                      </IconButton>
                    )}
                    {removable && (
                      <IconButton label="حذف راننده" tone="danger" disabled={busy} onClick={() => onRemove(driver)}>
                        <Trash2 className="size-[18px]" />
                      </IconButton>
                    )}
                  </div>
                </div>

                <dl className="grid grid-cols-2 gap-2 border-t border-dashed border-line py-3 ps-5 pe-4 text-[13px]">
                  {details.map((d) => (
                    <div key={d.label} className="flex min-w-0 items-center gap-2 rounded-lg bg-surface-2/70 px-2.5 py-1.5">
                      <d.icon className="size-3.5 shrink-0 text-muted" aria-hidden />
                      <div className="min-w-0">
                        <dt className="text-[11px] leading-4 text-muted">{d.label}</dt>
                        <dd dir={d.ltr ? 'ltr' : undefined} className={cn('truncate font-medium tabular-nums text-fg', d.ltr && 'text-start')}>
                          {d.value}
                        </dd>
                      </div>
                    </div>
                  ))}
                </dl>

                {driver.reviewNote && (
                  <p className="mx-4 mb-3 ms-5 flex items-start gap-2 rounded-lg bg-danger-soft px-3 py-2 text-[13px] leading-6 text-danger-fg">
                    <Info className="mt-1 size-3.5 shrink-0" aria-hidden />
                    <span>علت: {driver.reviewNote}</span>
                  </p>
                )}

                {canReview && driver.status !== 'APPROVED' && (
                  <div className="mt-auto flex gap-2 border-t border-line bg-surface-2/50 py-2.5 ps-5 pe-4">
                    <Button size="sm" className="flex-1 sm:flex-none" icon={<Check className="size-4" />} disabled={busy} onClick={() => onApprove(driver.id)}>
                      تایید راننده
                    </Button>
                    {driver.status === 'PENDING' && (
                      <Button size="sm" variant="dangerSoft" className="flex-1 sm:flex-none" icon={<X className="size-4" />} disabled={busy} onClick={() => onReject(driver.id)}>
                        رد
                      </Button>
                    )}
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </Card>
  )
}

// ---------------------------------------------------------------- summary

function SummaryRow({
  icon: Icon,
  label,
  children,
  strong,
  tone,
  highlight,
}: {
  icon: typeof Scale
  label: string
  children: ReactNode
  strong?: boolean
  tone?: 'success' | 'danger' | 'warning'
  highlight?: boolean
}) {
  return (
    <div
      className={cn(
        'flex items-center justify-between gap-3 rounded-xl px-2.5 py-2 text-sm',
        highlight && 'bg-surface-2/80',
        tone === 'success' && highlight && 'bg-success-soft/70',
        tone === 'danger' && highlight && 'bg-danger-soft/70',
        tone === 'warning' && highlight && 'bg-warning-soft/70',
      )}
    >
      <dt className="flex min-w-0 items-center gap-2.5 text-muted">
        <span
          className={cn(
            'flex size-8 shrink-0 items-center justify-center rounded-lg bg-surface-2 text-muted',
            tone === 'success' && 'bg-success-soft text-success-fg',
            tone === 'danger' && 'bg-danger-soft text-danger-fg',
            tone === 'warning' && 'bg-warning-soft text-warning-fg',
            !tone && strong && 'bg-primary-soft text-primary',
          )}
        >
          <Icon className="size-4" aria-hidden />
        </span>
        <span className="truncate">{label}</span>
      </dt>
      <dd
        className={cn(
          'min-w-0 text-end tabular-nums',
          strong ? 'font-bold text-fg' : 'font-medium text-fg',
          tone === 'success' && 'font-bold text-success-fg',
          tone === 'danger' && 'font-bold text-danger-fg',
          tone === 'warning' && 'font-bold text-warning-fg',
        )}
      >
        {children}
      </dd>
    </div>
  )
}

function SummaryCard({
  order,
  staff,
  canEditRemittance,
  onEditRemittance,
  canPay,
  onPay,
  onProforma,
}: {
  order: OrderDetail
  staff: boolean
  canEditRemittance: boolean
  onEditRemittance: () => void
  canPay: boolean
  onPay: () => void
  onProforma: () => void
}) {
  const finalized = order.finalizedAt !== null
  const balance = order.balance
  const credit = order.customer.balance ?? 0
  const hasApproved = order.approvedPaid > 0
  const settled = hasApproved && balance <= 0
  const showBalance = hasApproved && order.status !== 'CANCELED'
  const showPay = canPay && balance > 0 && order.status !== 'CANCELED'

  return (
    <div className="space-y-5">
      {order.remittanceNumber && (
        <Card className="bg-brand-gradient border-0 p-4 text-white shadow-[0_14px_30px_-14px_rgb(99_102_241/0.8)] sm:p-5">
          <p className="text-xs text-white/80">شماره حواله</p>
          <div className="mt-1 flex items-center gap-2">
            <span dir="ltr" className="text-2xl font-extrabold tracking-wider tabular-nums">
              {order.remittanceNumber}
            </span>
            <span className="rounded-lg bg-white/15 [&_button]:text-white [&_button:hover]:bg-white/20 [&_button:hover]:text-white">
              <CopyButton text={order.remittanceNumber} label="کپی شماره حواله" />
            </span>
            {canEditRemittance && (
              <button type="button" onClick={onEditRemittance} aria-label="ویرایش شماره حواله" className="ms-auto rounded-lg p-1.5 text-white/90 transition hover:bg-white/20">
                <Pencil className="size-4" />
              </button>
            )}
          </div>
          <p className="mt-2 text-xs text-white/80">راننده باید این شماره را هنگام بارگیری ارائه کند.</p>
        </Card>
      )}

      <Card className="overflow-hidden">
        <CardHeader title="خلاصه مالی" icon={<CircleDollarSign className="size-[18px]" />} />
        <dl className="space-y-0.5 p-3 sm:p-4">
          <SummaryRow icon={Scale} label="وزن تقریبی">
            <span className="flex flex-col items-end">
              <span>{formatKg(order.approxWeightKg)}</span>
              {kgToTonWords(order.approxWeightKg) && <span className="text-[11px] font-normal text-muted">{kgToTonWords(order.approxWeightKg)}</span>}
            </span>
          </SummaryRow>
          <SummaryRow icon={Package} label="جمع کالاها">
            {formatRial(order.subtotal)}
          </SummaryRow>
          <SummaryRow icon={Percent} label={`مالیات (${formatNumber(order.vatPercent)}٪)`}>
            {formatRial(order.vatAmount)}
          </SummaryRow>
          <SummaryRow icon={FileText} label="مبلغ پیش‌فاکتور" strong highlight tone={settled ? 'success' : undefined}>
            <span className="flex flex-col items-end">
              <span>{formatRial(order.payableAmount)}</span>
              {rialWords(order.payableAmount) && <span className="text-[11px] font-normal text-muted">{rialWords(order.payableAmount)}</span>}
            </span>
          </SummaryRow>
          {finalized && (
            <>
              <SummaryRow icon={Scale} label="وزن دقیق">
                <span className="flex flex-col items-end">
                  <span>{formatKg(order.actualWeightKg)}</span>
                  {kgDiffWords(order.actualWeightKg, order.approxWeightKg) && (
                    <span className="text-[11px] font-normal text-muted">{kgDiffWords(order.actualWeightKg, order.approxWeightKg)}</span>
                  )}
                </span>
              </SummaryRow>
              <SummaryRow icon={CircleDollarSign} label="مبلغ نهایی" strong highlight tone={settled ? 'success' : undefined}>
                <span className="flex flex-col items-end">
                  <span>{formatRial(order.finalPayable)}</span>
                  {rialWords(order.finalPayable) && <span className="text-[11px] font-normal text-muted">{rialWords(order.finalPayable)}</span>}
                </span>
              </SummaryRow>
            </>
          )}
          {hasApproved && (
            <SummaryRow icon={Check} label="پرداخت‌های تاییدشده" tone="success" highlight>
              {formatRial(order.approvedPaid)}
            </SummaryRow>
          )}
          {order.pendingPaid > 0 && (
            <SummaryRow icon={Hourglass} label="در انتظار تایید" tone="warning" highlight>
              {formatRial(order.pendingPaid)}
            </SummaryRow>
          )}
          {showBalance && (
            <SummaryRow
              icon={balance > 0 ? Wallet : Check}
              label={balance > 0 ? 'مانده قابل پرداخت' : balance < 0 ? 'اضافه‌پرداخت' : 'تسویه'}
              tone={balance > 0 ? 'danger' : 'success'}
              highlight
            >
              {balance === 0 ? 'کامل' : formatRial(Math.abs(Math.round(balance)))}
            </SummaryRow>
          )}
        </dl>
        {(showPay || order.status !== 'CANCELED') && (
          <div className="flex flex-wrap gap-2 px-3 pb-3 sm:px-4 sm:pb-4">
            {showPay && (
              <Button className="min-w-0 flex-1" icon={<CircleDollarSign className="size-4" />} onClick={onPay}>
                پرداخت
              </Button>
            )}
            {order.status !== 'CANCELED' && !['EXIT_ALLOWED', 'COMPLETED'].includes(order.status) && (
              <Button variant="outline" className="min-w-0 flex-1" icon={<Printer className="size-4" />} onClick={onProforma}>
                پیش‌فاکتور
              </Button>
            )}
            {['EXIT_ALLOWED', 'COMPLETED'].includes(order.status) && (
              <Button variant="outline" className="min-w-0 flex-1" icon={<FileText className="size-4" />} onClick={() => window.open(`/print/orders/${order.id}/final`, '_blank')}>
                فاکتور نهایی
              </Button>
            )}
          </div>
        )}
        {order.exitReleasedAt && (
          <p className="mx-3 mb-3 rounded-xl bg-warning-soft px-3 py-2 text-xs leading-6 text-warning-fg sm:mx-4 sm:mb-4">
            مجوز خروج با مانده بدهی صادر شده است: {order.exitReleaseReason}
          </p>
        )}
      </Card>

      {staff && (
        <Card className="p-4 sm:p-5">
          <p className="mb-1 text-xs font-bold text-muted">مشتری</p>
          <p className="text-sm font-bold text-fg">{order.customer.name}</p>
          <p dir="ltr" className="text-start text-[13px] text-muted">
            {order.customer.phone}
          </p>
          <div className="mt-3 flex items-center justify-between rounded-xl bg-surface-2 px-3.5 py-2.5 text-sm">
            <span className="text-muted">حساب مشتری</span>
            <span className={cn('font-bold', credit > 0 ? 'text-success-fg' : credit < 0 ? 'text-danger-fg' : 'text-fg')}>
              {credit === 0 ? 'تسویه' : `${formatRial(Math.abs(credit))} ${credit > 0 ? 'بستانکار' : 'بدهکار'}`}
            </span>
          </div>
        </Card>
      )}
    </div>
  )
}
