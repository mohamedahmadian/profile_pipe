import { useMemo } from 'react'
import { z } from 'zod'
import { Map } from 'lucide-react'
import { provincesApi } from '@/api/services'
import { CrudFormModal } from '@/components/crud/CrudFormModal'
import { CrudPage } from '@/components/crud/CrudPage'
import type { Column } from '@/components/table/DataTable'
import { Badge } from '@/components/ui/Feedback'
import { Input } from '@/components/ui/Field'
import { SearchableSelectField, toOptions } from '@/components/ui/SearchableSelect'
import { queryKeys, useCountries } from '@/hooks/queries'
import { requiredSelect, requiredText } from '@/lib/validation'
import type { ProvinceRecord } from '@/types'
import { ActiveSwitchRow, StatusBadge } from './shared'

const schema = z.object({
  name: requiredText('نام استان', 80),
  countryId: requiredSelect('کشور را انتخاب کنید'),
  isActive: z.boolean(),
})
type FormValues = z.infer<typeof schema>

const columns: Column<ProvinceRecord>[] = [
  { key: 'name', header: 'نام استان', primary: true, value: (p) => p.name, cell: (p) => <span className="font-bold text-fg">{p.name}</span> },
  { key: 'countryName', header: 'کشور', value: (p) => p.countryName },
  { key: 'cityCount', header: 'تعداد شهر', value: (p) => p.cityCount, cell: (p) => <Badge tone="primary">{p.cityCount.toLocaleString('fa-IR')}</Badge> },
  { key: 'isActive', header: 'وضعیت', value: (p) => (p.isActive ? 'فعال' : 'غیرفعال'), cell: (p) => <StatusBadge active={p.isActive} /> },
]

function ProvinceForm(props: { open: boolean; record: ProvinceRecord | null; onClose: () => void }) {
  const { data: countries } = useCountries(props.open)
  const countryOptions = useMemo(() => toOptions(countries), [countries])
  const defaultCountryId = countries?.find((c) => c.code === 'IR')?.id ?? countries?.[0]?.id ?? ''

  return (
    <CrudFormModal<FormValues, ProvinceRecord>
      {...props}
      entity="استان"
      schema={schema}
      getValues={(p) => ({ name: p?.name ?? '', countryId: p?.countryId ?? defaultCountryId, isActive: p?.isActive ?? true })}
      resetDeps={[defaultCountryId]}
      save={(v, p) => (p ? provincesApi.update(p.id, v) : provincesApi.create(v))}
      invalidate={[queryKeys.provinces, queryKeys.countries, queryKeys.cities]}
    >
      {({ register, control, formState: { errors } }) => (
        <>
          <SearchableSelectField control={control} name="countryId" label="کشور" required options={countryOptions} searchPlaceholder="جستجوی کشور..." />
          <Input label="نام استان" required error={errors.name?.message} {...register('name')} />
          <ActiveSwitchRow control={control} name="isActive" />
        </>
      )}
    </CrudFormModal>
  )
}

export default function ProvincesPage() {
  return (
    <CrudPage<ProvinceRecord>
      icon={Map}
      title="استان‌ها"
      description="مدیریت استان‌ها؛ استان‌های ایران به‌صورت پیش‌فرض تعریف شده‌اند"
      entity="استان"
      permission="provinces"
      columns={columns}
      queryKey={queryKeys.provinces}
      fetcher={provincesApi.page}
      remove={provincesApi.remove}
      invalidateOnRemove={[queryKeys.countries]}
      deleteHint="استانی که شهر دارد قابل حذف نیست."
      renderForm={(props) => <ProvinceForm {...props} />}
    />
  )
}
