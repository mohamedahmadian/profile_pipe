import { useEffect, useRef, useState } from 'react'
import { NavLink } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery } from '@tanstack/react-query'
import { z } from 'zod'
import { toast } from 'sonner'
import { Camera, Eye, EyeOff, KeyRound, Save, UserCog } from 'lucide-react'
import { getErrorMessage } from '@/api/client'
import { portalApi, profileApi } from '@/api/services'
import { Button } from '@/components/ui/Button'
import { Avatar, Card, CardHeader } from '@/components/ui/Card'
import { Badge } from '@/components/ui/Feedback'
import { Input } from '@/components/ui/Field'
import { PageHeader } from '@/components/ui/PageHeader'
import { useAuth } from '@/context/AuthContext'
import { useIsBuyer } from '@/hooks/useIsBuyer'
import { queryKeys } from '@/hooks/queries'
import { formatJalaliDate } from '@/lib/date'
import { applyServerErrors } from '@/lib/forms'
import { assetUrl, cn } from '@/lib/utils'
import { emailRule, passwordRule, PASSWORD_HINT, phoneRule, requiredText } from '@/lib/validation'

const profileSchema = z.object({
  fullName: requiredText('نام و نام خانوادگی'),
  email: emailRule,
  phone: phoneRule,
})
type ProfileValues = z.infer<typeof profileSchema>

const passwordSchema = z
  .object({
    currentPassword: z.string().min(1, 'رمز عبور فعلی الزامی است'),
    newPassword: passwordRule,
    confirmPassword: z.string().min(1, 'تکرار رمز عبور الزامی است'),
  })
  .refine((v) => v.newPassword === v.confirmPassword, { path: ['confirmPassword'], message: 'تکرار رمز عبور با رمز جدید یکسان نیست' })
type PasswordValues = z.infer<typeof passwordSchema>

function ProfileForm() {
  const { user, setUser } = useAuth()
  const isBuyer = useIsBuyer()
  const fileRef = useRef<HTMLInputElement>(null)
  const customer = useQuery({
    queryKey: [...queryKeys.portal, 'me'],
    queryFn: portalApi.me,
    enabled: isBuyer,
  })

  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isDirty },
  } = useForm<ProfileValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: { fullName: user?.fullName ?? '', email: user?.email ?? '', phone: user?.phone ?? '' },
  })

  useEffect(() => {
    if (user) reset({ fullName: user.fullName, email: user.email, phone: user.phone ?? '' })
  }, [user, reset])

  const mutation = useMutation({
    mutationFn: (values: ProfileValues) => profileApi.update(values),
    onSuccess: (me) => {
      setUser(me)
      toast.success('پروفایل با موفقیت ویرایش شد')
    },
    onError: (error) => {
      if (!applyServerErrors(error, setError, ['fullName', 'email', 'phone'])) toast.error(getErrorMessage(error))
      else toast.error('لطفاً خطاهای فرم را بررسی کنید')
    },
  })

  const avatarMutation = useMutation({
    mutationFn: (file: File) => profileApi.uploadAvatar(file),
    onSuccess: (me) => {
      setUser(me)
      toast.success('تصویر پروفایل با موفقیت تغییر کرد')
    },
    onError: (error) => toast.error(getErrorMessage(error)),
  })

  const onAvatar = (file: File | undefined) => {
    if (!file) return
    if (!file.type.startsWith('image/')) return void toast.error('فقط فایل تصویری مجاز است')
    if (file.size > 2 * 1024 * 1024) return void toast.error('حداکثر حجم تصویر ۲ مگابایت است')
    avatarMutation.mutate(file)
  }

  if (!user) return null

  return (
    <div className="grid items-start gap-6 lg:grid-cols-3">
      <Card className="p-6 text-center lg:col-span-1">
        <div className="relative mx-auto w-fit">
          <Avatar name={user.fullName} src={assetUrl(user.avatarUrl)} size={104} />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            disabled={avatarMutation.isPending}
            aria-label="تغییر تصویر پروفایل"
            className="bg-brand-gradient absolute -bottom-1 -end-1 flex size-9 items-center justify-center rounded-full text-white shadow-lg ring-4 ring-surface transition hover:scale-110 disabled:opacity-60"
          >
            <Camera className="size-4" />
          </button>
          <input ref={fileRef} type="file" accept="image/*" className="sr-only" tabIndex={-1} aria-label="انتخاب تصویر پروفایل" onChange={(e) => onAvatar(e.target.files?.[0])} />
        </div>
        <h2 className="mt-4 text-lg font-extrabold text-fg">{user.fullName}</h2>
        <div className="mt-3 flex flex-wrap justify-center gap-1.5">
          {user.roles.map((r) => (
            <Badge key={r.id} tone={r.name === 'admin' ? 'warning' : 'primary'}>
              {r.title}
            </Badge>
          ))}
        </div>
        <dl className="mt-4 space-y-2 text-start text-[13px]">
          {user.email && (
            <div className="flex items-start justify-between gap-3">
              <dt className="text-muted">ایمیل</dt>
              <dd dir="ltr" className="font-medium text-fg">{user.email}</dd>
            </div>
          )}
          {user.phone && (
            <div className="flex items-start justify-between gap-3">
              <dt className="text-muted">شماره تماس</dt>
              <dd dir="ltr" className="font-medium text-fg">{user.phone}</dd>
            </div>
          )}
          {isBuyer && (
            <>
              <div className="flex items-start justify-between gap-3">
                <dt className="text-muted">کد ملی</dt>
                <dd dir="ltr" className="font-medium text-fg">{customer.data?.nationalId || '—'}</dd>
              </div>
              <div className="flex items-start justify-between gap-3">
                <dt className="text-muted">کد پستی</dt>
                <dd dir="ltr" className="font-medium text-fg">{customer.data?.postalCode || '—'}</dd>
              </div>
              <div className="flex items-start justify-between gap-3">
                <dt className="shrink-0 text-muted">نشانی</dt>
                <dd className="font-medium text-fg">{customer.data?.address || '—'}</dd>
              </div>
              {customer.data?.economicCode && (
                <div className="flex items-start justify-between gap-3">
                  <dt className="text-muted">کد اقتصادی</dt>
                  <dd dir="ltr" className="font-medium text-fg">{customer.data.economicCode}</dd>
                </div>
              )}
            </>
          )}
        </dl>
        <p className="mt-4 text-xs text-muted">عضویت از {formatJalaliDate(user.createdAt)}</p>
      </Card>

      <Card className="lg:col-span-2">
        <CardHeader title="ویرایش اطلاعات" description="اطلاعات حساب کاربری خود را به‌روزرسانی کنید" icon={<UserCog className="size-5" />} />
        <form noValidate onSubmit={handleSubmit((v) => mutation.mutate(v))} className="grid gap-4 p-5 sm:grid-cols-2">
          <Input label="نام و نام خانوادگی" required wrapperClassName="sm:col-span-2" error={errors.fullName?.message} {...register('fullName')} />
          <Input label="ایمیل" required type="email" dir="ltr" className="text-start" error={errors.email?.message} {...register('email')} />
          <Input label="شماره تماس" type="tel" dir="ltr" className="text-start" error={errors.phone?.message} {...register('phone')} />
          <Input label="نام کاربری" dir="ltr" className="text-start" value={user.username} disabled readOnly hint="نام کاربری قابل تغییر نیست" onChange={() => undefined} wrapperClassName="sm:col-span-2" />
          <div className="flex justify-end sm:col-span-2">
            <Button type="submit" icon={<Save className="size-4" />} loading={mutation.isPending} disabled={!isDirty}>
              ذخیره تغییرات
            </Button>
          </div>
        </form>
      </Card>
    </div>
  )
}

function PasswordForm() {
  const [showCurrent, setShowCurrent] = useState(false)
  const [showNew, setShowNew] = useState(false)
  const [showConfirm, setShowConfirm] = useState(false)
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm<PasswordValues>({
    resolver: zodResolver(passwordSchema),
    defaultValues: { currentPassword: '', newPassword: '', confirmPassword: '' },
  })

  const mutation = useMutation({
    mutationFn: (values: PasswordValues) => profileApi.changePassword(values),
    onSuccess: () => {
      toast.success('رمز عبور با موفقیت تغییر کرد')
      reset()
    },
    onError: (error) => {
      if (!applyServerErrors(error, setError, ['currentPassword', 'newPassword', 'confirmPassword'])) toast.error(getErrorMessage(error))
      else toast.error('لطفاً خطاهای فرم را بررسی کنید')
    },
  })

  const toggle = (shown: boolean, setShown: (fn: (v: boolean) => boolean) => void) => (
    <button
      type="button"
      onClick={() => setShown((v) => !v)}
      aria-label={shown ? 'پنهان کردن رمز عبور' : 'نمایش رمز عبور'}
      className="flex size-8 items-center justify-center rounded-lg text-muted hover:bg-primary-soft hover:text-primary"
    >
      {shown ? <EyeOff className="size-[18px]" /> : <Eye className="size-[18px]" />}
    </button>
  )

  return (
    <Card className="mx-auto max-w-2xl">
      <CardHeader title="تغییر رمز عبور" description="برای امنیت بیشتر از رمز عبور قوی و منحصربه‌فرد استفاده کنید" icon={<KeyRound className="size-5" />} />
      <form noValidate onSubmit={handleSubmit((v) => mutation.mutate(v))} className="space-y-4 p-5">
        <Input label="رمز عبور فعلی" required type={showCurrent ? 'text' : 'password'} dir="ltr" className="text-start" autoComplete="current-password" endAdornment={toggle(showCurrent, setShowCurrent)} error={errors.currentPassword?.message} {...register('currentPassword')} />
        <Input label="رمز عبور جدید" required type={showNew ? 'text' : 'password'} dir="ltr" className="text-start" autoComplete="new-password" hint={PASSWORD_HINT} endAdornment={toggle(showNew, setShowNew)} error={errors.newPassword?.message} {...register('newPassword')} />
        <Input label="تکرار رمز عبور جدید" required type={showConfirm ? 'text' : 'password'} dir="ltr" className="text-start" autoComplete="new-password" endAdornment={toggle(showConfirm, setShowConfirm)} error={errors.confirmPassword?.message} {...register('confirmPassword')} />
        <div className="flex justify-end pt-2">
          <Button type="submit" icon={<Save className="size-4" />} loading={mutation.isPending}>
            تغییر رمز عبور
          </Button>
        </div>
      </form>
    </Card>
  )
}

export default function ProfilePage({ tab }: { tab: 'profile' | 'password' }) {
  const tabs = [
    { to: '/profile', label: 'ویرایش پروفایل', icon: UserCog, end: true },
    { to: '/profile/password', label: 'تغییر رمز عبور', icon: KeyRound, end: true },
  ]
  return (
    <>
      <PageHeader icon={tab === 'profile' ? UserCog : KeyRound} title="حساب کاربری" description="اطلاعات شخصی و تنظیمات امنیتی حساب شما" />
      <div role="tablist" aria-label="بخش‌های حساب کاربری" className="mb-6 inline-flex rounded-2xl border border-line bg-surface p-1 shadow-card">
        {tabs.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            role="tab"
            className={({ isActive }) =>
              cn(
                'flex items-center gap-2 rounded-xl px-4 py-2 text-[13px] font-medium transition',
                isActive ? 'bg-brand-gradient text-white shadow-md' : 'text-muted hover:text-primary',
              )
            }
          >
            <Icon className="size-4" aria-hidden />
            {label}
          </NavLink>
        ))}
      </div>
      {tab === 'profile' ? <ProfileForm /> : <PasswordForm />}
    </>
  )
}
