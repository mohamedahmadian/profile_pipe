import { useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { motion } from 'framer-motion'
import { toast } from 'sonner'
import { Eye, EyeOff, Lock, Moon, ShieldCheck, Sparkles, Sun, User, Users, Zap } from 'lucide-react'
import { getErrorMessage } from '@/api/client'
import { RegisterForm } from '@/components/auth/RegisterForm'
import { BrandLogo } from '@/components/layout/Brand'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Field'
import { useAuth } from '@/context/AuthContext'
import { useSettings } from '@/context/SettingsContext'
import { useTheme } from '@/context/ThemeContext'
import { LOGIN_OTP_ENABLED } from '@/lib/authFlags'
import { applyServerErrors } from '@/lib/forms'

const schema = z.object({
  username: z.string().trim().min(1, 'نام کاربری یا ایمیل را وارد کنید'),
  password: z.string().min(1, 'رمز عبور را وارد کنید'),
})
type FormValues = z.infer<typeof schema>

const FEATURES = [
  { icon: ShieldCheck, text: 'کنترل دسترسی دقیق بر اساس نقش' },
  { icon: Users, text: 'مدیریت کاربران و نقش‌ها' },
  { icon: Zap, text: 'سریع، امن و کاملاً ریسپانسیو' },
]

export default function LoginPage() {
  const { user, login, initializing } = useAuth()
  const { settings } = useSettings()
  const { theme, toggleTheme } = useTheme()
  const navigate = useNavigate()
  const location = useLocation()
  const [showPassword, setShowPassword] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [mode, setMode] = useState<'login' | 'register'>('login')
  /** Kept so the SMS login step can be turned back on with LOGIN_OTP_ENABLED. */
  const [loginOtp, setLoginOtp] = useState('')

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: { username: '', password: '' } })

  const from = (location.state as { from?: string } | null)?.from ?? '/'

  if (!initializing && user) return <Navigate to={from} replace />

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null)
    try {
      const me = await login(values.username, values.password)
      toast.success(`خوش آمدید ${me.fullName}`)
      navigate(from, { replace: true })
    } catch (error) {
      if (!applyServerErrors(error, setError, ['username', 'password'])) {
        const message = getErrorMessage(error)
        setFormError(message)
        toast.error(message)
      }
    }
  })

  return (
    <div className="grid min-h-dvh lg:grid-cols-[1.05fr_1fr]">
      {/* Showcase panel */}
      <div className="bg-brand-gradient relative hidden overflow-hidden p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <motion.div
          className="absolute -start-24 -top-24 size-96 rounded-full bg-white/10 blur-2xl"
          animate={{ y: [0, 30, 0], x: [0, 20, 0] }}
          transition={{ duration: 12, repeat: Infinity, ease: 'easeInOut' }}
          aria-hidden
        />
        <motion.div
          className="absolute -bottom-32 -end-20 size-[28rem] rounded-full bg-cyan-300/20 blur-3xl"
          animate={{ y: [0, -40, 0] }}
          transition={{ duration: 14, repeat: Infinity, ease: 'easeInOut' }}
          aria-hidden
        />
        <div className="relative flex items-center gap-3">
          <BrandLogo className="size-12" />
          <span className="text-xl font-extrabold">{settings.projectName}</span>
        </div>
        <div className="relative max-w-md">
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }}>
            <span className="mb-4 inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-medium backdrop-blur">
              <Sparkles className="size-3.5" aria-hidden /> پنل مدیریت مدرن
            </span>
            <h1 className="text-4xl font-extrabold leading-snug">همه چیز را در یک پنل، ساده و هوشمند مدیریت کنید</h1>
            <p className="mt-4 text-white/80">برای ادامه وارد حساب کاربری خود شوید.</p>
          </motion.div>
          <ul className="mt-10 space-y-4">
            {FEATURES.map(({ icon: Icon, text }, i) => (
              <motion.li
                key={text}
                initial={{ opacity: 0, x: 24 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.25 + i * 0.12 }}
                className="flex items-center gap-3"
              >
                <span className="flex size-10 items-center justify-center rounded-xl bg-white/15 backdrop-blur">
                  <Icon className="size-5" aria-hidden />
                </span>
                <span className="text-[15px] font-medium">{text}</span>
              </motion.li>
            ))}
          </ul>
        </div>
        <p className="relative text-xs text-white/60">© {new Date().toLocaleDateString('fa-IR', { year: 'numeric' })} {settings.projectName}</p>
      </div>

      {/* Form */}
      <div className="relative flex items-center justify-center px-5 py-10 sm:px-10">
        <button
          type="button"
          onClick={toggleTheme}
          aria-label={theme === 'dark' ? 'تغییر به تم روشن' : 'تغییر به تم تیره'}
          className="absolute start-5 top-5 flex size-10 items-center justify-center rounded-xl border border-line bg-surface text-muted transition hover:border-primary hover:text-primary"
        >
          {theme === 'dark' ? <Sun className="size-5" /> : <Moon className="size-5" />}
        </button>

        <motion.div
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: 'easeOut' }}
          className="w-full max-w-md"
        >
          <div className="mb-8 flex flex-col items-center text-center lg:items-start lg:text-start">
            <div className="mb-4 lg:hidden">
              <BrandLogo className="size-14" />
            </div>
            <h2 className="text-2xl font-extrabold text-fg">
              {mode === 'login' ? 'ورود به حساب کاربری' : 'ثبت‌نام مشتری جدید'}
            </h2>
            <p className="mt-1.5 text-sm text-muted">به {settings.projectName} خوش آمدید</p>
          </div>

          <div role="tablist" className="mb-4 grid grid-cols-2 gap-1 rounded-2xl border border-line bg-surface-2 p-1">
            {(
              [
                ['login', 'ورود'],
                ['register', 'ثبت‌نام'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={mode === key}
                onClick={() => setMode(key)}
                className={`rounded-xl px-4 py-2 text-sm font-semibold transition ${
                  mode === key ? 'bg-surface text-primary shadow-card' : 'text-muted hover:text-fg'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {mode === 'register' ? (
            <div className="rounded-3xl border border-line bg-surface p-6 shadow-card sm:p-8">
              <RegisterForm />
            </div>
          ) : (
          <form onSubmit={onSubmit} noValidate className="space-y-5 rounded-3xl border border-line bg-surface p-6 shadow-card sm:p-8">
            {formError && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                role="alert"
                className="rounded-xl bg-danger-soft px-4 py-3 text-[13px] font-medium text-danger-fg"
              >
                {formError}
              </motion.div>
            )}
            <Input
              label="نام کاربری، ایمیل یا شماره موبایل"
              autoComplete="username"
              autoFocus
              dir="ltr"
              className="text-start"
              startIcon={<User className="size-[18px]" />}
              error={errors.username?.message}
              {...register('username')}
            />
            <Input
              label="رمز عبور"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              dir="ltr"
              className="text-start"
              startIcon={<Lock className="size-[18px]" />}
              error={errors.password?.message}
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
              {...register('password')}
            />
            <div className="-mt-2 text-end">
              <Link to="/forgot-password" className="text-[13px] font-medium text-primary hover:underline">
                رمز عبور را فراموش کرده‌اید؟
              </Link>
            </div>
            {LOGIN_OTP_ENABLED && (
              <Input
                label="کد تأیید"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={loginOtp}
                onChange={(e) => setLoginOtp(e.target.value)}
              />
            )}
            <Button type="submit" size="lg" className="w-full" loading={isSubmitting}>
              ورود به پنل
            </Button>
          </form>
          )}
        </motion.div>
      </div>
    </div>
  )
}
