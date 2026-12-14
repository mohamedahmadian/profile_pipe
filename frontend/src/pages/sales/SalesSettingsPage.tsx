import { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { z } from 'zod'
import { BellOff, Landmark, MessageSquare, RotateCcw, Save, Settings2, Store } from 'lucide-react'
import { getErrorMessage } from '@/api/client'
import { salesApi } from '@/api/services'
import { Button } from '@/components/ui/Button'
import { Card, CardHeader } from '@/components/ui/Card'
import { ErrorState } from '@/components/ui/ErrorState'
import { PageSkeleton } from '@/components/ui/Feedback'
import { Input, Textarea } from '@/components/ui/Field'
import { NumberField } from '@/components/ui/MoneyInput'
import { PageHeader } from '@/components/ui/PageHeader'
import { queryKeys } from '@/hooks/queries'
import { applyServerErrors } from '@/lib/forms'
import { toLatinDigits } from '@/lib/format'
import type { SalesSettings } from '@/types'

const schema = z.object({
  vatPercent: z
    .string()
    .trim()
    .min(1, 'درصد مالیات را وارد کنید')
    .refine((v) => /^\d{1,3}(\.\d+)?$/.test(toLatinDigits(v)) && Number(toLatinDigits(v)) <= 100, 'عددی بین ۰ تا ۱۰۰ وارد کنید'),
  priceExpiryTime: z
    .string()
    .trim()
    .refine((v) => /^([01]?\d|2[0-3]):[0-5]\d$/.test(toLatinDigits(v)), 'ساعت را به‌صورت ۱۲:۰۰ وارد کنید'),
  sellerName: z.string().trim().max(120),
  sellerNationalId: z.string().trim().max(30),
  sellerEconomicCode: z.string().trim().max(30),
  sellerPostalCode: z.string().trim().max(20),
  sellerPhone: z.string().trim().max(30),
  sellerAddress: z.string().trim().max(300),
  bankName: z.string().trim().max(80),
  bankOwner: z.string().trim().max(120),
  bankAccount: z.string().trim().max(40),
  bankSheba: z.string().trim().max(40),
  proformaNote: z.string().trim().max(1000),
  smsTemplates: z.record(z.string(), z.string().max(400, 'متن پیامک حداکثر ۴۰۰ نویسه باشد')),
})
type FormValues = z.infer<typeof schema>

function toValues(s: SalesSettings): FormValues {
  return {
    vatPercent: String(s.vatPercent),
    priceExpiryTime: s.priceExpiryTime,
    sellerName: s.seller.name,
    sellerNationalId: s.seller.nationalId,
    sellerEconomicCode: s.seller.economicCode,
    sellerPostalCode: s.seller.postalCode,
    sellerPhone: s.seller.phone,
    sellerAddress: s.seller.address,
    bankName: s.bank.name,
    bankOwner: s.bank.owner,
    bankAccount: s.bank.account,
    bankSheba: s.bank.sheba,
    proformaNote: s.proformaNote,
    smsTemplates: Object.fromEntries(s.smsTemplates.map((t) => [t.key, t.template])),
  }
}

const PLACEHOLDERS = '{customer} {order} {amount} {remaining} {remittance} {driver} {plate} {weight} {total} {balance} {note}'

export default function SalesSettingsPage() {
  const queryClient = useQueryClient()
  const { data, isLoading, error, refetch } = useQuery({ queryKey: queryKeys.salesSettings, queryFn: salesApi.getSettings })
  const form = useForm<FormValues>({ resolver: zodResolver(schema) })
  const {
    register,
    handleSubmit,
    reset,
    setValue,
    setError,
    watch,
    formState: { errors, isDirty },
  } = form

  useEffect(() => {
    if (data) reset(toValues(data))
  }, [data, reset])

  const save = useMutation({
    mutationFn: (v: FormValues) =>
      salesApi.saveSettings({
        vatPercent: Number(toLatinDigits(v.vatPercent)),
        priceExpiryTime: toLatinDigits(v.priceExpiryTime),
        seller: {
          name: v.sellerName,
          nationalId: v.sellerNationalId,
          economicCode: v.sellerEconomicCode,
          postalCode: v.sellerPostalCode,
          phone: v.sellerPhone,
          address: v.sellerAddress,
        },
        bank: { name: v.bankName, owner: v.bankOwner, account: v.bankAccount, sheba: v.bankSheba },
        proformaNote: v.proformaNote || null,
        smsTemplates: v.smsTemplates,
      }),
    onSuccess: (saved) => {
      toast.success('تنظیمات ذخیره شد')
      queryClient.setQueryData(queryKeys.salesSettings, saved)
      void queryClient.invalidateQueries({ queryKey: queryKeys.salesInfo })
    },
    onError: (err) => {
      if (!applyServerErrors(err, setError, ['vatPercent', 'priceExpiryTime'])) toast.error(getErrorMessage(err))
    },
  })

  if (isLoading) return <PageSkeleton />
  if (error || !data) return <ErrorState error={error} onRetry={() => void refetch()} />

  const templates = watch('smsTemplates') ?? {}

  return (
    <form noValidate onSubmit={handleSubmit((v) => save.mutate(v))} className="space-y-5 pb-24">
      <PageHeader icon={Settings2} title="تنظیمات فروش" description="مالیات، اعتبار قیمت، اطلاعات فروشنده و حساب بانکی و متن پیامک‌های سیستم" />

      <Card>
        <CardHeader title="عمومی" description="مالیات بر ارزش افزوده و زمان اعتبار قیمت روزانه" icon={<Settings2 className="size-5" />} />
        <div className="grid gap-4 p-4 sm:grid-cols-2 sm:p-5">
          <NumberField control={form.control} name="vatPercent" label="درصد مالیات بر ارزش افزوده" required decimals={2} unit="درصد" error={errors.vatPercent?.message} />
          <Input
            label="ساعت پایان اعتبار قیمت امروز"
            required
            dir="ltr"
            placeholder="12:00"
            hint="صرفاً برای نمایش به خریدار؛ سفارش پس از این ساعت به‌صورت خودکار لغو نمی‌شود."
            error={errors.priceExpiryTime?.message}
            {...register('priceExpiryTime')}
          />
        </div>
      </Card>

      <Card>
        <CardHeader title="اطلاعات فروشنده" description="در پیش‌فاکتور و فاکتور نهایی چاپ می‌شود" icon={<Store className="size-5" />} />
        <div className="grid gap-4 p-4 sm:grid-cols-2 sm:p-5">
          <Input label="نام شرکت / فروشنده" error={errors.sellerName?.message} {...register('sellerName')} />
          <Input label="شناسه ملی" dir="ltr" error={errors.sellerNationalId?.message} {...register('sellerNationalId')} />
          <Input label="کد اقتصادی" dir="ltr" error={errors.sellerEconomicCode?.message} {...register('sellerEconomicCode')} />
          <Input label="کد پستی" dir="ltr" error={errors.sellerPostalCode?.message} {...register('sellerPostalCode')} />
          <Input label="تلفن" dir="ltr" error={errors.sellerPhone?.message} {...register('sellerPhone')} />
          <Textarea label="نشانی" rows={2} wrapperClassName="sm:col-span-2" error={errors.sellerAddress?.message} {...register('sellerAddress')} />
          <Textarea label="توضیحات پایین پیش‌فاکتور" rows={3} wrapperClassName="sm:col-span-2" error={errors.proformaNote?.message} {...register('proformaNote')} />
        </div>
      </Card>

      <Card>
        <CardHeader title="حساب بانکی" description="به خریدار هنگام پرداخت (کارت‌به‌کارت / فیش) نمایش داده می‌شود" icon={<Landmark className="size-5" />} />
        <div className="grid gap-4 p-4 sm:grid-cols-2 sm:p-5">
          <Input label="نام بانک" error={errors.bankName?.message} {...register('bankName')} />
          <Input label="صاحب حساب" error={errors.bankOwner?.message} {...register('bankOwner')} />
          <Input label="شماره حساب / کارت" dir="ltr" error={errors.bankAccount?.message} {...register('bankAccount')} />
          <Input label="شماره شبا" dir="ltr" placeholder="IR..." error={errors.bankSheba?.message} {...register('bankSheba')} />
        </div>
      </Card>

      <Card>
        <CardHeader title="متن پیامک‌ها" description="متن خالی یعنی آن پیامک ارسال نشود" icon={<MessageSquare className="size-5" />} />
        <div className="space-y-5 p-4 sm:p-5">
          <p className="rounded-xl bg-surface-2 px-3.5 py-2.5 text-xs leading-6 text-muted">
            متغیرهای قابل استفاده: <span dir="ltr" className="font-mono text-fg">{PLACEHOLDERS}</span>
          </p>
          {data.smsTemplates.map((t) => {
            const isEmpty = !(templates[t.key] ?? '').trim()
            return (
              <div key={t.key} className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor={`sms-${t.key}`} className="text-sm font-medium text-fg">
                    {t.title}
                  </label>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      disabled={isEmpty}
                      onClick={() => setValue(`smsTemplates.${t.key}`, '', { shouldDirty: true })}
                      className="inline-flex items-center gap-1 text-xs text-danger-fg transition hover:underline disabled:pointer-events-none disabled:opacity-40"
                    >
                      <BellOff className="size-3" aria-hidden /> عدم ارسال پیامک
                    </button>
                    <button
                      type="button"
                      disabled={templates[t.key] === t.defaultTemplate}
                      onClick={() => setValue(`smsTemplates.${t.key}`, t.defaultTemplate, { shouldDirty: true })}
                      className="inline-flex items-center gap-1 text-xs text-primary transition hover:underline disabled:pointer-events-none disabled:opacity-40"
                    >
                      <RotateCcw className="size-3" aria-hidden /> متن پیش‌فرض
                    </button>
                  </div>
                </div>
                <Textarea id={`sms-${t.key}`} rows={2} error={errors.smsTemplates?.[t.key]?.message} {...register(`smsTemplates.${t.key}`)} />
                {isEmpty && (
                  <p className="flex items-center gap-1.5 text-xs text-danger-fg" role="status">
                    <BellOff className="size-3.5 shrink-0" aria-hidden />
                    چون متنی در این کادر وجود ندارد، این پیامک ارسال نمی‌شود.
                  </p>
                )}
              </div>
            )
          })}
        </div>
      </Card>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 p-3 backdrop-blur-xl lg:start-72">
        <div className="mx-auto flex max-w-5xl items-center justify-end gap-2">
          <Button variant="secondary" disabled={!isDirty || save.isPending} onClick={() => reset(toValues(data))}>
            بازنشانی
          </Button>
          <Button type="submit" loading={save.isPending} disabled={!isDirty} icon={<Save className="size-4" />}>
            ذخیره تنظیمات
          </Button>
        </div>
      </div>
    </form>
  )
}
