import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useParams } from 'react-router-dom'
import { Controller, useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { z } from 'zod'
import { toast } from 'sonner'
import { CheckCircle2, Clock, CreditCard, FlaskConical, Lock, MessageSquareText, ShieldCheck, XCircle } from 'lucide-react'
import { getErrorMessage } from '@/api/client'
import { gatewayApi, type GatewayCardPayload } from '@/api/services'
import { CopyButton, InfoRow } from '@/components/orders/common'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { ErrorState } from '@/components/ui/ErrorState'
import { Input } from '@/components/ui/Field'
import { Badge, PageSkeleton } from '@/components/ui/Feedback'
import { useSettings } from '@/context/SettingsContext'
import { useSecondsLeft } from '@/hooks/useCountdown'
import { cardDigits, formatCardNumber, formatCountdown, formatMaskedCard } from '@/lib/card'
import { jalaliYearMonth } from '@/lib/date'
import { applyServerErrors } from '@/lib/forms'
import { formatNumber, formatRial, toLatinDigits } from '@/lib/format'
import { cardMonthRule, cardNumberRule, cardYearRule, cvv2Rule, dynamicPasswordRule } from '@/lib/validation'
import { cn } from '@/lib/utils'
import type { GatewayOtp, GatewaySession } from '@/types'

const schema = z.object({
  pan: cardNumberRule,
  cvv2: cvv2Rule,
  expMonth: cardMonthRule,
  expYear: cardYearRule,
  pin: dynamicPasswordRule,
})
type Values = z.infer<typeof schema>
const FIELDS = ['pan', 'cvv2', 'expMonth', 'expYear', 'pin']
const CARD_FIELDS = ['pan', 'cvv2', 'expMonth', 'expYear'] as const

const toCardPayload = (v: Pick<Values, 'pan' | 'cvv2' | 'expMonth' | 'expYear'>): GatewayCardPayload => ({
  pan: cardDigits(v.pan),
  cvv2: toLatinDigits(v.cvv2),
  expMonth: Number(toLatinDigits(v.expMonth)),
  expYear: Number(toLatinDigits(v.expYear)),
})

const FINAL_TITLE: Record<GatewaySession['status'], string> = {
  INIT: '',
  PAID: 'پرداخت با موفقیت انجام شد',
  VERIFIED: 'پرداخت با موفقیت انجام شد',
  FAILED: 'پرداخت ناموفق بود',
  CANCELED: 'پرداخت لغو شد',
  EXPIRED: 'زمان پرداخت به پایان رسید',
  REVERSED: 'تراکنش برگشت خورد',
}

/** Public page of the test payment gateway: the shop redirects the buyer here with the session `authority`. */
export default function GatewayPayPage() {
  const { authority = '' } = useParams()
  const queryClient = useQueryClient()
  const sessionKey = ['gateway-session', authority] as const
  const [autoRedirect, setAutoRedirect] = useState(false)

  const { data: session, isPending, error, refetch } = useQuery({
    queryKey: sessionKey,
    queryFn: () => gatewayApi.session(authority),
    retry: false,
    refetchOnWindowFocus: false,
  })

  // Clock difference measured when the session arrived (not on every render), so timers follow the server's clock.
  const serverTime = session?.serverTime
  const offsetMs = useMemo(() => (serverTime ? Date.parse(serverTime) - Date.now() : 0), [serverTime])
  const secondsLeft = useSecondsLeft(session?.expiresAt, offsetMs)
  const open = session?.status === 'INIT'

  // The session timed out while the payer was typing: let the server mark it as expired.
  useEffect(() => {
    if (open && secondsLeft === 0) void refetch()
  }, [open, secondsLeft, refetch])

  const update = (next: GatewaySession) => {
    queryClient.setQueryData(sessionKey, next)
    setAutoRedirect(true)
  }

  return (
    <div className="min-h-dvh bg-surface-2 px-4 py-6 sm:py-10">
      <div className="mx-auto w-full max-w-lg space-y-4">
        <header className="flex items-center gap-3">
          <span className="flex size-11 items-center justify-center rounded-2xl bg-primary-soft text-primary">
            <ShieldCheck className="size-6" aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <h1 className="text-base font-extrabold text-fg">درگاه پرداخت اینترنتی</h1>
            <p className="text-xs text-muted">پرداخت امن با کارت‌های عضو شبکه شتاب</p>
          </div>
          <Badge tone="warning" dot>
            حالت آزمایشی
          </Badge>
        </header>

        <div className="flex items-start gap-2.5 rounded-xl bg-warning-soft px-4 py-3 text-[13px] leading-6 text-warning-fg">
          <FlaskConical className="mt-0.5 size-4 shrink-0" aria-hidden />
          <p>این درگاه آزمایشی است. هیچ مبلغی از کارت شما کسر نمی‌شود و اطلاعات کارت ذخیره نمی‌گردد؛ از کارت‌های آزمایشی پایین صفحه استفاده کنید.</p>
        </div>

        {isPending ? (
          <PageSkeleton />
        ) : error || !session ? (
          <Card>
            <ErrorState error={error ?? new Error('پرداخت یافت نشد')} onRetry={() => void refetch()} />
          </Card>
        ) : (
          <>
            <Summary session={session} secondsLeft={open ? secondsLeft : null} />
            {open ? (
              <CardForm session={session} offsetMs={offsetMs} onSession={update} onStale={() => void refetch()} />
            ) : (
              <ResultPanel session={session} autoRedirect={autoRedirect} />
            )}
          </>
        )}
      </div>
    </div>
  )
}

function Summary({ session, secondsLeft }: { session: GatewaySession; secondsLeft: number | null }) {
  const { settings } = useSettings()
  return (
    <Card className="p-5">
      <dl className="divide-y divide-line">
        <InfoRow label="پذیرنده">{settings.projectName}</InfoRow>
        <InfoRow label="شرح پرداخت">{session.description}</InfoRow>
        <InfoRow label="مبلغ قابل پرداخت" strong>
          <span className="block text-base">{formatRial(session.amount)}</span>
          <span className="block text-xs font-normal text-muted">{formatNumber(Math.round(session.amount / 10))} تومان</span>
        </InfoRow>
        {secondsLeft !== null && (
          <InfoRow label="زمان باقی‌مانده" tone={secondsLeft <= 60 ? 'danger' : undefined}>
            <span className="inline-flex items-center gap-1.5 tabular-nums">
              <Clock className="size-4" aria-hidden />
              {formatCountdown(secondsLeft)}
            </span>
          </InfoRow>
        )}
      </dl>
    </Card>
  )
}

function CardForm({
  session,
  offsetMs,
  onSession,
  onStale,
}: {
  session: GatewaySession
  offsetMs: number
  onSession: (session: GatewaySession) => void
  onStale: () => void
}) {
  const [otp, setOtp] = useState<GatewayOtp | null>(null)
  const {
    control,
    register,
    handleSubmit,
    setError,
    setValue,
    trigger,
    getValues,
    formState: { errors },
  } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { pan: '', cvv2: '', expMonth: '', expYear: '', pin: '' },
  })

  const resendLeft = useSecondsLeft(otp?.resendAt ?? session.otpResendAt, offsetMs)
  const otpLeft = useSecondsLeft(otp?.expiresAt ?? session.otpExpiresAt, offsetMs)
  const otpRequested = Boolean(otp ?? session.otpResendAt)

  const onError = (err: unknown) => {
    if (applyServerErrors(err, setError, FIELDS)) return
    toast.error(getErrorMessage(err))
    // 409: the session was finished in another tab / expired meanwhile.
    if ((err as { response?: { status?: number } }).response?.status === 409) onStale()
  }

  const otpMutation = useMutation({
    mutationFn: (card: GatewayCardPayload) => gatewayApi.requestOtp(session.authority, card),
    onSuccess: (data) => {
      setOtp(data)
      toast.success(data.message)
    },
    onError,
  })
  const payMutation = useMutation({
    mutationFn: (v: Values) => gatewayApi.pay(session.authority, { ...toCardPayload(v), pin: toLatinDigits(v.pin) }),
    onSuccess: onSession,
    onError,
  })
  const cancelMutation = useMutation({
    mutationFn: () => gatewayApi.cancel(session.authority),
    onSuccess: onSession,
    onError,
  })
  const busy = otpMutation.isPending || payMutation.isPending || cancelMutation.isPending

  const requestOtp = async () => {
    if (!(await trigger([...CARD_FIELDS]))) return
    otpMutation.mutate(toCardPayload(getValues()))
  }

  const fillTestCard = (pan: string) => {
    const year = (jalaliYearMonth().year + 2) % 100
    setValue('pan', formatCardNumber(pan), { shouldValidate: true })
    setValue('cvv2', '123', { shouldValidate: true })
    setValue('expMonth', '12', { shouldValidate: true })
    setValue('expYear', String(year).padStart(2, '0'), { shouldValidate: true })
  }

  const expiryError = errors.expMonth?.message ?? errors.expYear?.message

  return (
    <>
      <Card className="p-5">
        <form onSubmit={handleSubmit((v) => payMutation.mutate(v))} noValidate className="space-y-4">
          <Controller
            control={control}
            name="pan"
            render={({ field }) => (
              <Input
                label="شماره کارت"
                dir="ltr"
                inputMode="numeric"
                autoComplete="cc-number"
                placeholder="0000 0000 0000 0000"
                className="text-start tracking-wider tabular-nums"
                startIcon={<CreditCard className="size-[18px]" />}
                error={errors.pan?.message}
                name={field.name}
                ref={field.ref}
                value={field.value}
                onBlur={field.onBlur}
                onChange={(event) => field.onChange(formatCardNumber(event.target.value))}
              />
            )}
          />

          <div className="grid grid-cols-2 gap-3">
            <Input
              label="CVV2"
              dir="ltr"
              inputMode="numeric"
              autoComplete="cc-csc"
              maxLength={4}
              placeholder="---"
              className="text-center tabular-nums"
              startIcon={<Lock className="size-[18px]" />}
              error={errors.cvv2?.message}
              {...register('cvv2')}
            />
            <div className="space-y-1.5">
              <span className="block text-[13px] font-medium text-fg">تاریخ انقضا (شمسی)</span>
              <div className="flex items-center gap-2" dir="ltr">
                <Input
                  aria-label="ماه انقضا"
                  inputMode="numeric"
                  maxLength={2}
                  placeholder="ماه"
                  autoComplete="cc-exp-month"
                  className={cn('text-center tabular-nums', errors.expMonth && 'border-danger')}
                  wrapperClassName="flex-1"
                  {...register('expMonth')}
                />
                <span className="text-muted" aria-hidden>
                  /
                </span>
                <Input
                  aria-label="سال انقضا (دو رقم)"
                  inputMode="numeric"
                  maxLength={2}
                  placeholder="سال"
                  autoComplete="cc-exp-year"
                  className={cn('text-center tabular-nums', errors.expYear && 'border-danger')}
                  wrapperClassName="flex-1"
                  {...register('expYear')}
                />
              </div>
              {expiryError && (
                <p role="alert" className="text-xs text-danger-fg">
                  {expiryError}
                </p>
              )}
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-start gap-2">
              <Input
                label="رمز پویا (رمز دوم یکبار مصرف)"
                dir="ltr"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={8}
                placeholder="------"
                className="text-center tracking-[0.3em] tabular-nums"
                wrapperClassName="flex-1"
                error={errors.pin?.message}
                {...register('pin')}
              />
              <Button
                variant="secondary"
                className="mt-[1.6rem] h-11 shrink-0"
                loading={otpMutation.isPending}
                disabled={busy || resendLeft > 0}
                onClick={() => void requestOtp()}
              >
                {resendLeft > 0 ? `ارسال مجدد (${formatCountdown(resendLeft)})` : otpRequested ? 'ارسال مجدد رمز' : 'دریافت رمز پویا'}
              </Button>
            </div>
            {otpRequested && otpLeft > 0 && (
              <p className="text-xs text-muted">
                {otp?.bankName ? `کارت ${otp.bankName} · ` : ''}رمز پویا تا {formatCountdown(otpLeft)} دیگر معتبر است.
              </p>
            )}
            {otpRequested && otpLeft === 0 && <p className="text-xs text-danger-fg">رمز پویا منقضی شده است؛ رمز جدید دریافت کنید.</p>}
            {otp && (
              <div className="flex items-center gap-2.5 rounded-xl border border-dashed border-warning/50 bg-warning-soft/60 px-3 py-2.5 text-[13px] text-warning-fg">
                <MessageSquareText className="size-4 shrink-0" aria-hidden />
                <span className="min-w-0 flex-1">
                  پیامک آزمایشی: رمز پویای شما <b dir="ltr" className="tabular-nums">{otp.testOtp}</b> است.
                </span>
                <button
                  type="button"
                  onClick={() => setValue('pin', otp.testOtp, { shouldValidate: true })}
                  className="shrink-0 rounded-lg bg-warning/15 px-2.5 py-1 text-xs font-medium transition hover:bg-warning/25"
                >
                  درج در فرم
                </button>
              </div>
            )}
          </div>

          <div className="flex flex-col gap-2 pt-1 sm:flex-row-reverse">
            <Button type="submit" size="lg" className="flex-1" loading={payMutation.isPending} disabled={busy}>
              پرداخت {formatRial(session.amount)}
            </Button>
            <Button size="lg" variant="secondary" loading={cancelMutation.isPending} disabled={busy} onClick={() => cancelMutation.mutate()}>
              انصراف
            </Button>
          </div>
          <p className="text-center text-xs text-muted">
            پس از {formatNumber(session.limits.maxAttempts)} بار ورود اشتباه رمز پویا، این پرداخت متوقف می‌شود.
          </p>
        </form>
      </Card>

      <details open className="rounded-2xl border border-line bg-surface shadow-card">
        <summary className="flex cursor-pointer select-none items-center gap-2 px-5 py-3.5 text-sm font-bold text-fg">
          <FlaskConical className="size-4 text-primary" aria-hidden />
          کارت‌های آزمایشی
        </summary>
        <p className="border-t border-line px-5 py-3 text-xs leading-6 text-muted">
          با «درج در فرم» اطلاعات کارت پر می‌شود (CVV2: ۱۲۳، انقضا: دو سال بعد). هر کارت معتبر دیگری هم پرداخت موفق دارد.
        </p>
        <ul className="divide-y divide-line border-t border-line">
          {session.testCards.map((card) => (
            <li key={card.pan} className="flex items-center gap-3 px-5 py-3">
              <span className="min-w-0 flex-1">
                <span className="block text-[13px] font-medium text-fg">{card.title}</span>
                <span dir="ltr" className="block text-start text-xs tabular-nums text-muted">
                  {formatCardNumber(card.pan)}
                </span>
              </span>
              <Badge tone={card.success ? 'success' : 'danger'}>{card.success ? 'موفق' : 'ناموفق'}</Badge>
              <CopyButton text={card.pan} label="کپی شماره کارت" />
              <Button size="sm" variant="soft" disabled={busy} onClick={() => fillTestCard(card.pan)}>
                درج در فرم
              </Button>
            </li>
          ))}
        </ul>
      </details>
    </>
  )
}

function ResultPanel({ session, autoRedirect }: { session: GatewaySession; autoRedirect: boolean }) {
  const success = session.status === 'PAID' || session.status === 'VERIFIED'
  const [left, setLeft] = useState(5)
  const { redirectUrl } = session

  useEffect(() => {
    if (!autoRedirect || !redirectUrl) return
    const timer = window.setInterval(() => setLeft((s) => s - 1), 1000)
    return () => window.clearInterval(timer)
  }, [autoRedirect, redirectUrl])

  useEffect(() => {
    if (autoRedirect && redirectUrl && left <= 0) window.location.assign(redirectUrl)
  }, [autoRedirect, redirectUrl, left])

  const Icon = success ? CheckCircle2 : XCircle
  let details: ReactNode = null
  if (success) {
    details = (
      <dl className="mt-5 divide-y divide-line rounded-xl border border-line px-4 text-start">
        <InfoRow label="شماره مرجع (RRN)">
          <span dir="ltr" className="tabular-nums">
            {session.refId}
          </span>
        </InfoRow>
        <InfoRow label="شماره پیگیری">
          <span dir="ltr" className="tabular-nums">
            {session.traceNo}
          </span>
        </InfoRow>
        <InfoRow label="شماره کارت">
          <span dir="ltr" className="tabular-nums">
            {formatMaskedCard(session.cardPan)}
          </span>
        </InfoRow>
        {session.bankName && <InfoRow label="بانک صادرکننده">{session.bankName}</InfoRow>}
      </dl>
    )
  }

  return (
    <Card className="p-6 text-center">
      <span className={cn('mx-auto flex size-16 items-center justify-center rounded-full', success ? 'bg-success-soft text-success-fg' : 'bg-danger-soft text-danger-fg')}>
        <Icon className="size-9" aria-hidden />
      </span>
      <h2 className="mt-4 text-lg font-extrabold text-fg">{FINAL_TITLE[session.status]}</h2>
      {!success && session.failReason && <p className="mt-1.5 text-sm text-danger-fg">{session.failReason}</p>}
      {details}
      {redirectUrl && (
        <div className="mt-6 space-y-2">
          <Button size="lg" className="w-full" onClick={() => window.location.assign(redirectUrl)}>
            بازگشت به فروشگاه
          </Button>
          {autoRedirect && <p className="text-xs text-muted">انتقال خودکار تا {formatCountdown(Math.max(left, 0))} دیگر…</p>}
        </div>
      )}
    </Card>
  )
}
