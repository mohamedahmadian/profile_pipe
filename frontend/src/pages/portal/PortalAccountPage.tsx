import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ArrowDownLeft, ArrowUpRight, Phone, Receipt, User, Wallet } from 'lucide-react'
import { portalApi } from '@/api/services'
import { Card, CardHeader } from '@/components/ui/Card'
import { ErrorState } from '@/components/ui/ErrorState'
import { EmptyState, PageSkeleton } from '@/components/ui/Feedback'
import { PageHeader } from '@/components/ui/PageHeader'
import { queryKeys } from '@/hooks/queries'
import { formatJalaliDateTime } from '@/lib/date'
import { formatNumber, formatRial } from '@/lib/format'
import { cn } from '@/lib/utils'

export default function PortalAccountPage() {
  const me = useQuery({ queryKey: [...queryKeys.portal, 'me'], queryFn: portalApi.me })
  const ledger = useQuery({ queryKey: [...queryKeys.portal, 'ledger'], queryFn: portalApi.ledger })

  if (me.isLoading || ledger.isLoading) return <PageSkeleton />
  if (me.error || ledger.error || !me.data || !ledger.data) return <ErrorState error={me.error ?? ledger.error} onRetry={() => { void me.refetch(); void ledger.refetch() }} />

  const balance = ledger.data.balance
  const tone = balance > 0 ? 'credit' : balance < 0 ? 'debt' : 'zero'

  return (
    <>
      <PageHeader icon={Wallet} title="حساب من" description="مانده حساب و گردش بدهکاری و بستانکاری شما" />

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-1">
          <div className="bg-brand-gradient rounded-2xl p-5 text-white shadow-pop">
            <p className="text-[13px] opacity-90">{tone === 'credit' ? 'مانده بستانکاری شما' : tone === 'debt' ? 'مانده بدهی شما' : 'مانده حساب'}</p>
            <p className="mt-1 text-3xl font-extrabold">{formatRial(Math.abs(balance))}</p>
            <p className="mt-2 text-xs opacity-85">
              {tone === 'credit' ? 'این مبلغ را می‌توانید هنگام پرداخت سفارش بعدی از اعتبار حساب کسر کنید.' : tone === 'debt' ? 'لطفاً مبلغ را در اولین فرصت تسویه کنید.' : 'حساب شما تسویه است.'}
            </p>
          </div>
          <Card className="space-y-3 p-4 text-sm">
            <div className="flex items-center gap-3">
              <User className="size-4 text-muted" aria-hidden />
              <span className="font-bold text-fg">{me.data.name}</span>
            </div>
            <div className="flex items-center gap-3">
              <Phone className="size-4 text-muted" aria-hidden />
              <span dir="ltr">{me.data.phone}</span>
            </div>
          </Card>
        </div>

        <Card className="lg:col-span-2">
          <CardHeader title="گردش حساب" icon={<Receipt className="size-5" />} />
          {ledger.data.entries.length === 0 ? (
            <EmptyState icon={Receipt} title="گردشی ثبت نشده" description="پس از توزین و تسویه سفارش‌ها، بدهکاری یا بستانکاری شما اینجا نمایش داده می‌شود." />
          ) : (
            <ul className="divide-y divide-line">
              {ledger.data.entries.map((e) => {
                const credit = e.type === 'CREDIT'
                return (
                  <li key={e.id} className="flex items-center gap-3 px-4 py-3.5 sm:px-5">
                    <span className={cn('flex size-10 shrink-0 items-center justify-center rounded-xl', credit ? 'bg-success-soft text-success-fg' : 'bg-danger-soft text-danger-fg')}>
                      {credit ? <ArrowDownLeft className="size-5" /> : <ArrowUpRight className="size-5" />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-fg">{e.description ?? (credit ? 'بستانکاری' : 'بدهکاری')}</p>
                      <p className="text-xs text-muted">
                        {formatJalaliDateTime(e.createdAt)}
                      </p>
                    </div>
                    <div className="text-end">
                      <p className={cn('text-sm font-extrabold', credit ? 'text-success-fg' : 'text-danger-fg')}>
                        {credit ? '+' : '−'} {formatNumber(e.amount)}
                      </p>
                      {e.orderNumber && (
                        <Link to="/portal/orders" className="text-xs text-primary hover:underline">
                          سفارش #{formatNumber(e.orderNumber)}
                        </Link>
                      )}
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </Card>
      </div>
    </>
  )
}
