import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { toast } from 'sonner'
import { Eye, EyeOff, KeyRound, Lock, MessageSquareText, Smartphone, User } from 'lucide-react'
import { getErrorMessage } from '@/api/client'
import { authApi } from '@/api/services'
import { Button } from '@/components/ui/Button'
import { Input, Select } from '@/components/ui/Field'
import { useAuth } from '@/context/AuthContext'
import { REGISTER_OTP_ENABLED } from '@/lib/authFlags'
import { applyServerErrors } from '@/lib/forms'
import { toLatinDigits } from '@/lib/format'
import { mobileRule, PASSWORD_HINT, passwordRule, requiredText } from '@/lib/validation'
import { CUSTOMER_TYPE_OPTIONS } from '@/pages/customers/CustomerForm'

const detailsSchema = z
  .object({
    type: z.enum(['REAL', 'LEGAL']),
    name: requiredText('نام', 150),
    phone: mobileRule,
    password: passwordRule,
    confirm: z.string().min(1, 'تکرار رمز عبور را وارد کنید'),
  })
  .refine((v) => v.password === v.confirm, { path: ['confirm'], message: 'رمز عبور و تکرار آن یکسان نیست' })
type DetailsValues = z.infer<typeof detailsSchema>

const codeSchema = z.object({
  code: z
    .string()
    .trim()
    .transform(toLatinDigits)
    .refine((v) => /^[0-9]{6}$/.test(v), 'کد تأیید باید ۶ رقم باشد'),
})
type CodeValues = z.infer<typeof codeSchema>

const ltr = { dir: 'ltr' as const, className: 'text-start' }

/** Customer self-registration: details first, then the 6-digit code sent to the mobile number; signs in on success. */
export function RegisterForm() {
  const { registerCustomer } = useAuth()
  const [details, setDetails] = useState<DetailsValues | null>(null)
  const [cooldown, setCooldown] = useState(0)
  const [resending, setResending] = useState(false)
  const [devCode, setDevCode] = useState<string | null>(null)
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirm, setShowConfirm] = useState(false)

  const detailsForm = useForm<DetailsValues>({
    resolver: zodResolver(detailsSchema),
    defaultValues: { type: 'REAL', name: '', phone: '', password: '', confirm: '' },
  })
  const codeForm = useForm<CodeValues>({ resolver: zodResolver(codeSchema), defaultValues: { code: '' } })

  const type = detailsForm.watch('type')

  useEffect(() => {
    if (cooldown <= 0) return
    const timer = window.setTimeout(() => setCooldown((s) => s - 1), 1000)
    return () => window.clearTimeout(timer)
  }, [cooldown])

  const sendCode = async (phone: string) => {
    const result = await authApi.registerRequestCode(phone)
    setCooldown(result.resendAfterSeconds)
    // Set by the server only while the SMS gateway is not live yet.
    setDevCode(result.devCode ?? null)
  }

  const onDetails = detailsForm.handleSubmit(async (values) => {
    try {
      if (!REGISTER_OTP_ENABLED) {
        const me = await registerCustomer({
          type: values.type,
          name: values.name,
          phone: values.phone,
          password: values.password,
        })
        toast.success(`خوش آمدید ${me.fullName}`)
        return
      }
      await sendCode(values.phone)
      setDetails(values)
      codeForm.reset({ code: '' })
      toast.success('کد تأیید پیامک شد')
    } catch (error) {
      if (!applyServerErrors(error, detailsForm.setError, ['type', 'name', 'phone', 'password'])) {
        toast.error(getErrorMessage(error))
      }
    }
  })

  const onResend = async () => {
    if (!details) return
    setResending(true)
    try {
      await sendCode(details.phone)
      toast.success('کد جدید ارسال شد')
    } catch (error) {
      toast.error(getErrorMessage(error))
    } finally {
      setResending(false)
    }
  }

  const onRegister = codeForm.handleSubmit(async ({ code }) => {
    if (!details) return
    try {
      const me = await registerCustomer({
        type: details.type,
        name: details.name,
        phone: details.phone,
        password: details.password,
        code,
      })
      toast.success(`خوش آمدید ${me.fullName}`)
    } catch (error) {
      if (!applyServerErrors(error, codeForm.setError, ['code'])) toast.error(getErrorMessage(error))
    }
  })

  const passwordToggle = (shown: boolean, setShown: (fn: (v: boolean) => boolean) => void) => (
    <button
      type="button"
      onClick={() => setShown((v) => !v)}
      aria-label={shown ? 'پنهان کردن رمز عبور' : 'نمایش رمز عبور'}
      className="flex size-8 items-center justify-center rounded-lg text-muted transition hover:bg-primary-soft hover:text-primary"
    >
      {shown ? <EyeOff className="size-[18px]" /> : <Eye className="size-[18px]" />}
    </button>
  )

  if (REGISTER_OTP_ENABLED && details) {
    return (
      <form onSubmit={onRegister} noValidate className="space-y-5">
        {devCode ? (
          <div className="space-y-1 rounded-xl border border-line bg-primary-soft px-4 py-3 text-center">
            <p className="text-[13px] text-muted">سامانه پیامکی هنوز راه‌اندازی نشده است؛ کد تأیید شما:</p>
            <p dir="ltr" className="text-2xl font-bold tracking-[0.3em] text-primary">
              {devCode}
            </p>
          </div>
        ) : (
          <p className="text-[13px] text-muted">
            کد ۶ رقمی به شماره <span dir="ltr">{details.phone}</span> پیامک شد. آن را وارد کنید.
          </p>
        )}
        <Input
          label="کد تأیید"
          inputMode="numeric"
          autoComplete="one-time-code"
          autoFocus
          maxLength={6}
          startIcon={<KeyRound className="size-[18px]" />}
          error={codeForm.formState.errors.code?.message}
          {...ltr}
          {...codeForm.register('code')}
        />
        <Button type="submit" size="lg" className="w-full" loading={codeForm.formState.isSubmitting}>
          ثبت‌نام و ورود
        </Button>
        <div className="flex items-center justify-between gap-3 text-[13px]">
          <button type="button" onClick={() => setDetails(null)} className="text-muted transition hover:text-primary">
            ویرایش مشخصات / شماره
          </button>
          <button
            type="button"
            onClick={() => void onResend()}
            disabled={cooldown > 0 || resending}
            className="font-medium text-primary transition hover:underline disabled:cursor-not-allowed disabled:text-muted disabled:no-underline"
          >
            {cooldown > 0 ? `ارسال مجدد کد (${cooldown.toLocaleString('fa-IR')} ثانیه)` : 'ارسال مجدد کد'}
          </button>
        </div>
      </form>
    )
  }

  const errors = detailsForm.formState.errors
  return (
    <form onSubmit={onDetails} noValidate className="space-y-5">
      <Select label="نوع مشتری" required error={errors.type?.message} {...detailsForm.register('type')}>
        {CUSTOMER_TYPE_OPTIONS.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </Select>
      <Input
        label={type === 'LEGAL' ? 'نام شرکت' : 'نام و نام خانوادگی'}
        required
        autoComplete="name"
        startIcon={<User className="size-[18px]" />}
        error={errors.name?.message}
        {...detailsForm.register('name')}
      />
      <Input
        label="شماره موبایل"
        required
        inputMode="tel"
        autoComplete="tel"
        placeholder="09123456789"
        hint="نام کاربری شما همین شماره است"
        startIcon={<Smartphone className="size-[18px]" />}
        error={errors.phone?.message}
        {...ltr}
        {...detailsForm.register('phone')}
      />
      <Input
        label="رمز عبور"
        required
        type={showPassword ? 'text' : 'password'}
        autoComplete="new-password"
        hint={PASSWORD_HINT}
        startIcon={<Lock className="size-[18px]" />}
        endAdornment={passwordToggle(showPassword, setShowPassword)}
        error={errors.password?.message}
        {...ltr}
        {...detailsForm.register('password')}
      />
      <Input
        label="تکرار رمز عبور"
        required
        type={showConfirm ? 'text' : 'password'}
        autoComplete="new-password"
        startIcon={<Lock className="size-[18px]" />}
        endAdornment={passwordToggle(showConfirm, setShowConfirm)}
        error={errors.confirm?.message}
        {...ltr}
        {...detailsForm.register('confirm')}
      />
      <Button
        type="submit"
        size="lg"
        className="w-full"
        icon={REGISTER_OTP_ENABLED ? <MessageSquareText className="size-4" /> : undefined}
        loading={detailsForm.formState.isSubmitting}
      >
        {REGISTER_OTP_ENABLED ? 'ارسال کد تأیید' : 'ثبت‌نام و ورود'}
      </Button>
    </form>
  )
}
