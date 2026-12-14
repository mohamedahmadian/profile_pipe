import { z } from 'zod'
import { Globe } from 'lucide-react'
import { countriesApi } from '@/api/services'
import { CrudFormModal } from '@/components/crud/CrudFormModal'
import { CrudPage } from '@/components/crud/CrudPage'
import type { Column } from '@/components/table/DataTable'
import { Badge } from '@/components/ui/Feedback'
import { Input } from '@/components/ui/Field'
import { queryKeys } from '@/hooks/queries'
import { optionalText, requiredText } from '@/lib/validation'
import type { CountryRecord } from '@/types'
import { ActiveSwitchRow, StatusBadge } from './shared'

const schema = z.object({
  name: requiredText('نام کشور', 80),
  nameEn: optionalText(80),
  code: z
    .string()
    .trim()
    .regex(/^[A-Za-z]{2,3}$/, 'کد کشور باید ۲ یا ۳ حرف انگلیسی باشد (مثل IR)'),
  phoneCode: z.string().trim().regex(/^(\+?[0-9]{1,4})?$/, 'پیش‌شماره معتبر نیست (مثل +98)'),
  isActive: z.boolean(),
})
type FormValues = z.infer<typeof schema>

const toValues = (c: CountryRecord | null): FormValues => ({
  name: c?.name ?? '',
  nameEn: c?.nameEn ?? '',
  code: c?.code ?? '',
  phoneCode: c?.phoneCode ?? '',
  isActive: c?.isActive ?? true,
})

const columns: Column<CountryRecord>[] = [
  { key: 'name', header: 'نام کشور', primary: true, value: (c) => c.name, cell: (c) => <span className="font-bold text-fg">{c.name}</span> },
  { key: 'nameEn', header: 'نام انگلیسی', value: (c) => c.nameEn ?? '', cell: (c) => <span dir="ltr" className="inline-block text-muted">{c.nameEn || '—'}</span> },
  {
    key: 'code',
    header: 'کد',
    value: (c) => c.code,
    cell: (c) => (
      <code dir="ltr" className="rounded-md bg-surface-2 px-2 py-0.5 text-xs text-muted">
        {c.code}
      </code>
    ),
  },
  { key: 'phoneCode', header: 'پیش‌شماره', value: (c) => c.phoneCode ?? '', cell: (c) => <span dir="ltr" className="inline-block">{c.phoneCode || '—'}</span> },
  { key: 'provinceCount', header: 'تعداد استان', value: (c) => c.provinceCount, cell: (c) => <Badge tone="primary">{c.provinceCount.toLocaleString('fa-IR')}</Badge> },
  { key: 'isActive', header: 'وضعیت', value: (c) => (c.isActive ? 'فعال' : 'غیرفعال'), cell: (c) => <StatusBadge active={c.isActive} /> },
]

export default function CountriesPage() {
  return (
    <CrudPage<CountryRecord>
      icon={Globe}
      title="کشورها"
      description="مدیریت فهرست کشورها؛ کشور ایران به‌صورت پیش‌فرض تعریف شده است"
      entity="کشور"
      permission="countries"
      columns={columns}
      queryKey={queryKeys.countries}
      fetcher={countriesApi.page}
      remove={countriesApi.remove}
      deleteHint="کشوری که استان دارد قابل حذف نیست."
      renderForm={(props) => (
        <CrudFormModal<FormValues, CountryRecord>
          {...props}
          entity="کشور"
          schema={schema}
          getValues={toValues}
          save={(v, c) => (c ? countriesApi.update(c.id, v) : countriesApi.create(v))}
          invalidate={[queryKeys.countries, queryKeys.provinces, queryKeys.cities]}
          className="grid gap-4 sm:grid-cols-2"
        >
          {({ register, control, formState: { errors } }) => (
            <>
              <Input label="نام کشور" required error={errors.name?.message} {...register('name')} />
              <Input label="نام انگلیسی" dir="ltr" className="text-start" error={errors.nameEn?.message} {...register('nameEn')} />
              <Input label="کد کشور" required dir="ltr" className="text-start uppercase" hint="مثال: IR" error={errors.code?.message} {...register('code')} />
              <Input label="پیش‌شماره تلفن" dir="ltr" className="text-start" hint="مثال: +98" error={errors.phoneCode?.message} {...register('phoneCode')} />
              <div className="sm:col-span-2">
                <ActiveSwitchRow control={control} name="isActive" />
              </div>
            </>
          )}
        </CrudFormModal>
      )}
    />
  )
}
