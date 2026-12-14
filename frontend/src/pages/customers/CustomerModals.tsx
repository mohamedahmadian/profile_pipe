import { useQuery } from '@tanstack/react-query'
import { ArrowDownLeft, ArrowUpRight, Receipt } from 'lucide-react'
import { customersApi } from '@/api/services'
import { SetPasswordModal } from '@/components/access/SetPasswordModal'
import { ErrorState } from '@/components/ui/ErrorState'
import { EmptyState, Skeleton } from '@/components/ui/Feedback'
import { Modal } from '@/components/ui/Modal'
import { queryKeys } from '@/hooks/queries'
import { formatJalaliDateTime } from '@/lib/date'
import { formatNumber, formatRial } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { CustomerRecord } from '@/types'

/** Creates the buyer's panel login (username = mobile) or changes its password: typed or generated, optionally by SMS. */
export function CustomerAccountModal({ open, onClose, customer }: { open: boolean; onClose: () => void; customer: CustomerRecord | null }) {
  return (
    <SetPasswordModal
      open={open && Boolean(customer)}
      onClose={onClose}
      title={customer?.hasAccount ? 'تغییر رمز پنل خریدار' : 'ایجاد حساب پنل خریدار'}
      accountName={customer ? `${customer.name} · نام کاربری: ${customer.phone}` : undefined}
      phone={customer?.phone}
      submitLabel={customer?.hasAccount ? 'ثبت رمز جدید' : 'ایجاد حساب'}
      save={(body) => customersApi.setAccount(customer!.id, body)}
      invalidate={[queryKeys.customers]}
    />
  )
}

/** Debt / credit ledger of one customer. */
export function CustomerLedgerModal({ open, onClose, customer }: { open: boolean; onClose: () => void; customer: CustomerRecord | null }) {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: [...queryKeys.customers, 'ledger', customer?.id],
    queryFn: () => customersApi.ledger(customer!.id),
    enabled: open && Boolean(customer),
  })
  const balance = data?.balance ?? 0

  return (
    <Modal open={open} onClose={onClose} title="حساب بدهکاری / بستانکاری" description={customer?.name} size="md" icon={<Receipt className="size-5" />}>
      {isLoading ? (
        <Skeleton className="h-40 rounded-2xl" />
      ) : error || !data ? (
        <ErrorState error={error} onRetry={() => void refetch()} />
      ) : (
        <div className="space-y-4">
          <div className={cn('rounded-2xl px-4 py-3.5', balance > 0 ? 'bg-success-soft text-success-fg' : balance < 0 ? 'bg-danger-soft text-danger-fg' : 'bg-surface-2 text-fg')}>
            <p className="text-xs opacity-80">{balance > 0 ? 'مشتری بستانکار است (فروشنده بدهکار)' : balance < 0 ? 'مشتری بدهکار است' : 'تسویه'}</p>
            <p className="text-xl font-extrabold">{formatRial(Math.abs(balance))}</p>
          </div>
          {data.entries.length === 0 ? (
            <EmptyState icon={Receipt} title="گردشی ثبت نشده" />
          ) : (
            <ul className="max-h-80 divide-y divide-line overflow-y-auto rounded-xl border border-line">
              {data.entries.map((e) => (
                <li key={e.id} className="flex items-center gap-3 px-3.5 py-3">
                  {e.type === 'CREDIT' ? <ArrowDownLeft className="size-4 shrink-0 text-success" aria-hidden /> : <ArrowUpRight className="size-4 shrink-0 text-danger" aria-hidden />}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] text-fg">{e.description ?? (e.type === 'CREDIT' ? 'بستانکاری' : 'بدهکاری')}</p>
                    <p className="text-[11px] text-muted">
                      {formatJalaliDateTime(e.createdAt)}
                      {e.orderNumber ? ` · سفارش #${formatNumber(e.orderNumber)}` : ''}
                    </p>
                  </div>
                  <span className={cn('shrink-0 text-[13px] font-bold', e.type === 'CREDIT' ? 'text-success-fg' : 'text-danger-fg')}>
                    {e.type === 'CREDIT' ? '+' : '−'} {formatNumber(e.amount)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </Modal>
  )
}
