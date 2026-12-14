import { Link, useSearchParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { CheckCircle2, CreditCard, XCircle } from 'lucide-react'
import { portalOrdersApi } from '@/api/services'
import { InfoRow } from '@/components/orders/common'
import { ORDER_KEYS } from '@/components/orders/keys'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { ErrorState } from '@/components/ui/ErrorState'
import { PageSkeleton } from '@/components/ui/Feedback'
import { PageHeader } from '@/components/ui/PageHeader'
import { formatMaskedCard } from '@/lib/card'
import { formatJalaliDateTime } from '@/lib/date'
import { formatRial } from '@/lib/format'
import { cn } from '@/lib/utils'

/**
 * Callback page of the payment gateway: `/payment/callback?Authority=...&Status=OK|NOK`.
 * It asks the server to verify the payment with the gateway (safe to repeat) and shows the receipt.
 */
export default function PaymentResultPage() {
  const [params] = useSearchParams()
  const queryClient = useQueryClient()
  const authority = params.get('Authority') ?? ''
  const status = params.get('Status') === 'OK' ? 'OK' : 'NOK'

  const { data, error, isPending, refetch } = useQuery({
    queryKey: ['gateway-verify', authority, status],
    enabled: authority !== '',
    queryFn: async () => {
      const result = await portalOrdersApi.verifyGatewayPayment(authority, status)
      for (const queryKey of ORDER_KEYS) void queryClient.invalidateQueries({ queryKey })
      return result
    },
    retry: false,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
  })

  if (!authority) {
    return (
      <div className="mx-auto max-w-xl">
        <Card>
          <ErrorState error={new Error('اطلاعات بازگشت از درگاه پرداخت معتبر نیست')} />
        </Card>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-xl">
      <PageHeader title="نتیجه پرداخت آنلاین" description="بازگشت از درگاه پرداخت" icon={CreditCard} />
      {isPending ? (
        <Card className="p-6">
          <p className="mb-4 text-center text-sm text-muted">در حال تایید پرداخت با درگاه، لطفاً صبر کنید…</p>
          <PageSkeleton />
        </Card>
      ) : error || !data ? (
        <Card>
          <ErrorState error={error} onRetry={() => void refetch()} />
        </Card>
      ) : (
        <Card className="p-6 text-center">
          <span
            className={cn(
              'mx-auto flex size-16 items-center justify-center rounded-full',
              data.success ? 'bg-success-soft text-success-fg' : 'bg-danger-soft text-danger-fg',
            )}
          >
            {data.success ? <CheckCircle2 className="size-9" aria-hidden /> : <XCircle className="size-9" aria-hidden />}
          </span>
          <h2 className="mt-4 text-lg font-extrabold text-fg">{data.success ? 'پرداخت شما با موفقیت انجام شد' : 'پرداخت انجام نشد'}</h2>
          <p className={cn('mt-1.5 text-sm', data.success ? 'text-muted' : 'text-danger-fg')}>
            {data.success ? 'پرداخت در سفارش شما ثبت و تایید شد.' : data.message}
          </p>

          <dl className="mt-5 divide-y divide-line rounded-xl border border-line px-4 text-start">
            <InfoRow label="سفارش">شماره {data.orderNumber.toLocaleString('fa-IR')}</InfoRow>
            <InfoRow label="مبلغ" strong>
              {formatRial(data.amount)}
            </InfoRow>
            {data.success && (
              <>
                <InfoRow label="شماره مرجع (RRN)">
                  <span dir="ltr" className="tabular-nums">
                    {data.refId ?? '—'}
                  </span>
                </InfoRow>
                <InfoRow label="شماره پیگیری">
                  <span dir="ltr" className="tabular-nums">
                    {data.traceNo ?? '—'}
                  </span>
                </InfoRow>
                <InfoRow label="شماره کارت">
                  <span dir="ltr" className="tabular-nums">
                    {formatMaskedCard(data.cardPan)}
                  </span>
                </InfoRow>
                {data.bankName && <InfoRow label="بانک">{data.bankName}</InfoRow>}
                {data.paidAt && <InfoRow label="زمان پرداخت">{formatJalaliDateTime(data.paidAt)}</InfoRow>}
              </>
            )}
          </dl>

          <div className="mt-6 flex flex-col gap-2 sm:flex-row-reverse">
            <Link to={`/portal/orders/${data.orderId}`} className="flex-1">
              <Button size="lg" className="w-full">
                {data.success ? 'مشاهده سفارش' : 'بازگشت به سفارش و تلاش مجدد'}
              </Button>
            </Link>
          </div>
        </Card>
      )}
    </div>
  )
}
