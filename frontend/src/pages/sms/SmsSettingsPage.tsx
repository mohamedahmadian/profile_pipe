import { useEffect } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { z } from 'zod'
import { toast } from 'sonner'
import { Cog, KeyRound, Save } from 'lucide-react'
import { getErrorMessage } from '@/api/client'
import { smsApi } from '@/api/services'
import { Button } from '@/components/ui/Button'
import { Card, CardHeader } from '@/components/ui/Card'
import { ErrorState } from '@/components/ui/ErrorState'
import { Input, Select, Switch } from '@/components/ui/Field'
import { Skeleton } from '@/components/ui/Feedback'
import { PageHeader } from '@/components/ui/PageHeader'
import { useAuth } from '@/context/AuthContext'
import { applyServerErrors } from '@/lib/forms'
import { SimulationNotice } from './shared'

const schema = z.object({
  enabled: z.boolean(),
  provider: z.string().min(1, 'سرویس‌دهنده را انتخاب کنید'),
  senderNumber: z.string().trim().regex(/^(\+?[0-9]{3,20})?$/, 'شماره فرستنده معتبر نیست'),
  username: z.string().trim().max(100, 'حداکثر ۱۰۰ کاراکتر'),
  apiKey: z.string().trim().max(300, 'حداکثر ۳۰۰ کاراکتر'),
})
type FormValues = z.infer<typeof schema>

const QUERY_KEY = ['sms', 'settings'] as const

export default function SmsSettingsPage() {
  const { can } = useAuth()
  const queryClient = useQueryClient()
  const canEdit = can('sms.settings.update')
  const { data, isLoading, isError, error, refetch } = useQuery({ queryKey: QUERY_KEY, queryFn: smsApi.getSettings })

  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isDirty },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { enabled: true, provider: 'log', senderNumber: '', username: '', apiKey: '' },
  })

  useEffect(() => {
    if (data) reset({ enabled: data.enabled, provider: data.provider, senderNumber: data.senderNumber, username: data.username, apiKey: '' })
  }, [data, reset])

  const mutation = useMutation({
    mutationFn: (v: FormValues) => smsApi.updateSettings({ ...v, apiKey: v.apiKey || undefined }),
    onSuccess: (saved) => {
      toast.success('تنظیمات پیامک با موفقیت ذخیره شد')
      queryClient.setQueryData(QUERY_KEY, saved)
    },
    onError: (err) => {
      if (!applyServerErrors(err, setError, ['provider', 'senderNumber', 'username', 'apiKey'])) toast.error(getErrorMessage(err))
      else toast.error('لطفاً خطاهای فرم را بررسی کنید')
    },
  })

  return (
    <>
      <PageHeader icon={Cog} title="تنظیمات پیامک" description="سرویس‌دهنده، شماره فرستنده و اطلاعات اتصال به پنل پیامک" />
      <SimulationNotice />

      {isError ? (
        <div className="rounded-2xl border border-line bg-surface shadow-card">
          <ErrorState error={error} onRetry={() => void refetch()} />
        </div>
      ) : isLoading || !data ? (
        <Skeleton className="h-80 w-full rounded-2xl" />
      ) : (
        <form noValidate onSubmit={handleSubmit((v) => mutation.mutate(v))} className="grid gap-5 lg:grid-cols-2">
          <Card>
            <CardHeader title="تنظیمات عمومی" description="فعال‌سازی و انتخاب سرویس‌دهنده" icon={<Cog className="size-[18px]" />} />
            <div className="space-y-4 p-5">
              <div className="flex items-center justify-between rounded-xl border border-line bg-surface-2 px-4 py-3">
                <div>
                  <p className="text-sm font-medium text-fg">فعال بودن سامانه پیامک</p>
                  <p className="text-xs text-muted">در حالت غیرفعال، درخواست‌های ارسال با وضعیت «ناموفق» ثبت می‌شوند</p>
                </div>
                <Controller
                  control={control}
                  name="enabled"
                  render={({ field }) => <Switch checked={field.value} onChange={field.onChange} label="فعال بودن سامانه پیامک" disabled={!canEdit} />}
                />
              </div>
              <Select label="سرویس‌دهنده" required disabled={!canEdit} error={errors.provider?.message} {...register('provider')}>
                {data.providers.map((p) => (
                  <option key={p.value} value={p.value}>
                    {p.label}
                  </option>
                ))}
              </Select>
              <Input
                label="شماره فرستنده"
                dir="ltr"
                className="text-start"
                disabled={!canEdit}
                hint="مثال: 3000xxxx یا 10008888"
                error={errors.senderNumber?.message}
                {...register('senderNumber')}
              />
            </div>
          </Card>

          <Card>
            <CardHeader title="اطلاعات اتصال" description="برای سرویس‌دهنده‌های واقعی استفاده می‌شود" icon={<KeyRound className="size-[18px]" />} />
            <div className="space-y-4 p-5">
              <Input label="نام کاربری پنل" dir="ltr" className="text-start" disabled={!canEdit} error={errors.username?.message} {...register('username')} />
              <Input
                label="کلید API"
                type="password"
                dir="ltr"
                autoComplete="new-password"
                className="text-start"
                disabled={!canEdit}
                placeholder={data.hasApiKey ? '••••••••  (ذخیره شده)' : ''}
                hint={data.hasApiKey ? 'برای نگه‌داشتن کلید فعلی این فیلد را خالی بگذارید' : 'کلید API هرگز در پاسخ سرور نمایش داده نمی‌شود'}
                error={errors.apiKey?.message}
                {...register('apiKey')}
              />
            </div>
          </Card>

          {canEdit && (
            <div className="flex justify-end lg:col-span-2">
              <Button type="submit" size="lg" icon={<Save className="size-4" />} loading={mutation.isPending} disabled={!isDirty}>
                ذخیره تنظیمات
              </Button>
            </div>
          )}
        </form>
      )}
    </>
  )
}
