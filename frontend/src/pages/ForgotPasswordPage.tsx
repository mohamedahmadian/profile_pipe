import { useEffect, useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { motion } from 'framer-motion'
import { toast } from 'sonner'
import { ArrowRight, Eye, EyeOff, KeyRound, Lock, MessageSquareText, Smartphone } from 'lucide-react'
import { getErrorMessage } from '@/api/client'
import { authApi } from '@/api/services'
import { BrandLogo } from '@/components/layout/Brand'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Field'
import { useAuth } from '@/context/AuthContext'
import { useSettings } from '@/context/SettingsContext'
import { applyServerErrors } from '@/lib/forms'
import { toLatinDigits } from '@/lib/format'
import { PASSWORD_HINT, passwordRule } from '@/lib/validation'

const requestSchema = z.object({
  username: z.string().trim().min(1, 'نام کاربری یا شماره موبایل را وارد کنید'),
})
type RequestValues = z.infer<typeof requestSchema>

const resetSchema = z
  .object({
    code: z
      .string()
      .trim()
      .transform(toLatinDigits)
      .refine((v) => /^[0-9]{6}$/.test(v), 'کد تأیید باید ۶ رقم باشد'),
    password: passwordRule,
    confirm: z.string().min(1, 'تکرار رمز عبور را وارد کنید'),
  })
  .refine((v) => v.password === v.confirm, { path: ['confirm'], message: 'رمز عبور و تکرار آن یکسان نیست' })
type ResetValues = z.infer<typeof resetSchema>

const ltr = { dir: 'ltr' as const, className: 'text-start' }

/** Public page: the account's mobile number receives a 6-digit code which is exchanged for a new password. */
export default function ForgotPasswordPage() {
  const { user, initializing } = useAuth()
  const { settings } = useSettings()
  const navigate = useNavigate()
  const [username, setUsername] = useState<string | null>(null)
  const [cooldown, setCooldown] = useState(0)
  const [resending, setResending] = useState(false)
  const [devCode, setDevCode] = useState<string | null>(null)
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirm, setShowConfirm] = useState(false)

  const requestForm = useForm<RequestValues>({ resolver: zodResolver(requestSchema), defaultValues: { username: '' } })
  const resetForm = useForm<ResetValues>({
    resolver: zodResolver(resetSchema),
    defaultValues: { code: '', password: '', confirm: '' },
  })

  useEffect(() => {
    if (cooldown <= 0) return
    const timer = window.setTimeout(() => setCooldown((s) => s - 1), 1000)
    return () => window.clearTimeout(timer)
  }, [cooldown])

  if (!initializing && user) return <Navigate to="/" replace />

  const sendCode = async (name: string) => {
    const result = await authApi.forgotPassword(name)
    setCooldown(result.resendAfterSeconds)
    // Set by the server only while the SMS gateway is not live yet.
    setDevCode(result.devCode ?? null)
  }

  const onRequest = requestForm.handleSubmit(async (values) => {
    try {
      await sendCode(values.username)
      setUsername(values.username)
      toast.success('اگر حساب کاربری با این مشخصات وجود داشته باشد، کد تأیید پیامک می‌شود')
    } catch (error) {
      if (!applyServerErrors(error, requestForm.setError, ['username'])) toast.error(getErrorMessage(error))
    }
  })

  const onResend = async () => {
    if (!username) return
    setResending(true)
    try {
      await sendCode(username)
      toast.success('کد جدید ارسال شد')
    } catch (error) {
      toast.error(getErrorMessage(error))
    } finally {
      setResending(false)
    }
  }

  const onReset = resetForm.handleSubmit(async (values) => {
    try {
      await authApi.resetPassword({ username: username ?? '', code: values.code, password: values.password })
      toast.success('رمز عبور جدید ثبت شد؛ اکنون وارد شوید')
      navigate('/login', { replace: true })
    } catch (error) {
      if (!applyServerErrors(error, resetForm.setError, ['code', 'password'])) toast.error(getErrorMessage(error))
    }
  })

  return (
    <div className="flex min-h-dvh items-center justify-center px-5 py-10">
      <motion.div
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: 'easeOut' }}
        className="w-full max-w-md"
      >
        <div className="mb-8 flex flex-col items-center text-center">
          <BrandLogo className="mb-4 size-14" />
          <h1 className="text-2xl font-extrabold text-fg">فراموشی رمز عبور</h1>
          <p className="mt-1.5 text-sm text-muted">
            {username === null
              ? `نام کاربری (شماره موبایل) خود را در ${settings.projectName} وارد کنید تا کد تأیید برایتان پیامک شود`
              : 'کد ۶ رقمی پیامک‌شده و رمز عبور جدید را وارد کنید'}
          </p>
        </div>

        {username === null ? (
          <form onSubmit={onRequest} noValidate className="space-y-5 rounded-3xl border border-line bg-surface p-6 shadow-card sm:p-8">
            <Input
              label="نام کاربری یا شماره موبایل"
              autoComplete="username"
              autoFocus
              startIcon={<Smartphone className="size-[18px]" />}
              placeholder="09123456789"
              error={requestForm.formState.errors.username?.message}
              {...ltr}
              {...requestForm.register('username')}
            />
            <Button type="submit" size="lg" className="w-full" icon={<MessageSquareText className="size-4" />} loading={requestForm.formState.isSubmitting}>
              ارسال کد تأیید
            </Button>
          </form>
        ) : (
          <form onSubmit={onReset} noValidate className="space-y-5 rounded-3xl border border-line bg-surface p-6 shadow-card sm:p-8">
            {devCode && (
              <div className="space-y-1 rounded-xl border border-line bg-primary-soft px-4 py-3 text-center">
                <p className="text-[13px] text-muted">سامانه پیامکی هنوز راه‌اندازی نشده است؛ کد تأیید شما:</p>
                <p dir="ltr" className="text-2xl font-bold tracking-[0.3em] text-primary">
                  {devCode}
                </p>
              </div>
            )}
            <Input
              label="کد تأیید"
              inputMode="numeric"
              autoComplete="one-time-code"
              autoFocus
              maxLength={6}
              startIcon={<KeyRound className="size-[18px]" />}
              error={resetForm.formState.errors.code?.message}
              {...ltr}
              {...resetForm.register('code')}
            />
            <Input
              label="رمز عبور جدید"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              hint={PASSWORD_HINT}
              startIcon={<Lock className="size-[18px]" />}
              endAdornment={
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'پنهان کردن رمز عبور' : 'نمایش رمز عبور'}
                  className="flex size-8 items-center justify-center rounded-lg text-muted transition hover:bg-primary-soft hover:text-primary"
                >
                  {showPassword ? <EyeOff className="size-[18px]" /> : <Eye className="size-[18px]" />}
                </button>
              }
              error={resetForm.formState.errors.password?.message}
              {...ltr}
              {...resetForm.register('password')}
            />
            <Input
              label="تکرار رمز عبور جدید"
              type={showConfirm ? 'text' : 'password'}
              autoComplete="new-password"
              startIcon={<Lock className="size-[18px]" />}
              endAdornment={
                <button
                  type="button"
                  onClick={() => setShowConfirm((v) => !v)}
                  aria-label={showConfirm ? 'پنهان کردن رمز عبور' : 'نمایش رمز عبور'}
                  className="flex size-8 items-center justify-center rounded-lg text-muted transition hover:bg-primary-soft hover:text-primary"
                >
                  {showConfirm ? <EyeOff className="size-[18px]" /> : <Eye className="size-[18px]" />}
                </button>
              }
              error={resetForm.formState.errors.confirm?.message}
              {...ltr}
              {...resetForm.register('confirm')}
            />
            <Button type="submit" size="lg" className="w-full" loading={resetForm.formState.isSubmitting}>
              ثبت رمز عبور جدید
            </Button>
            <div className="flex items-center justify-between gap-3 text-[13px]">
              <button
                type="button"
                onClick={() => setUsername(null)}
                className="text-muted transition hover:text-primary"
              >
                تغییر شماره / نام کاربری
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
        )}

        <p className="mt-6 text-center text-sm">
          <Link to="/login" className="inline-flex items-center gap-1.5 text-muted transition hover:text-primary">
            <ArrowRight className="size-4" aria-hidden /> بازگشت به صفحه ورود
          </Link>
        </p>
      </motion.div>
    </div>
  )
}
