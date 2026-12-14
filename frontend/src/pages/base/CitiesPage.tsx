import { useMemo, useState } from 'react'
import { z } from 'zod'
import { Building2 } from 'lucide-react'
import { citiesApi } from '@/api/services'
import { CrudFormModal } from '@/components/crud/CrudFormModal'
import { CrudPage } from '@/components/crud/CrudPage'
import type { Column } from '@/components/table/DataTable'
import { Input } from '@/components/ui/Field'
import { SearchableSelect, SearchableSelectField, toOptions } from '@/components/ui/SearchableSelect'
import { useAuth } from '@/context/AuthContext'
import { queryKeys, useProvinces } from '@/hooks/queries'
import { requiredSelect, requiredText } from '@/lib/validation'
import type { CityRecord } from '@/types'
import { ActiveSwitchRow, StatusBadge } from './shared'

const schema = z.object({
  name: requiredText('نام شهر', 80),
  provinceId: requiredSelect('استان را انتخاب کنید'),
  isActive: z.boolean(),
})
type FormValues = z.infer<typeof schema>

const columns: Column<CityRecord>[] = [
  { key: 'name', header: 'نام شهر', primary: true, value: (c) => c.name, cell: (c) => <span className="font-bold text-fg">{c.name}</span> },
  { key: 'provinceName', header: 'استان', value: (c) => c.provinceName },
  { key: 'countryName', header: 'کشور', value: (c) => c.countryName },
  { key: 'isActive', header: 'وضعیت', value: (c) => (c.isActive ? 'فعال' : 'غیرفعال'), cell: (c) => <StatusBadge active={c.isActive} /> },
]

function CityForm(props: { open: boolean; record: CityRecord | null; onClose: () => void; defaultProvinceId: string }) {
  const { defaultProvinceId, ...modalProps } = props
  const { data: provinces } = useProvinces(props.open)
  const provinceOptions = useMemo(() => toOptions(provinces), [provinces])

  return (
    <CrudFormModal<FormValues, CityRecord>
      {...modalProps}
      entity="شهر"
      schema={schema}
      getValues={(c) => ({ name: c?.name ?? '', provinceId: c?.provinceId ?? defaultProvinceId, isActive: c?.isActive ?? true })}
      resetDeps={[defaultProvinceId]}
      save={(v, c) => (c ? citiesApi.update(c.id, v) : citiesApi.create(v))}
      invalidate={[queryKeys.cities, queryKeys.provinces]}
    >
      {({ register, control, formState: { errors } }) => (
        <>
          <SearchableSelectField control={control} name="provinceId" label="استان" required options={provinceOptions} searchPlaceholder="جستجوی استان..." />
          <Input label="نام شهر" required error={errors.name?.message} {...register('name')} />
          <ActiveSwitchRow control={control} name="isActive" />
        </>
      )}
    </CrudFormModal>
  )
}

export default function CitiesPage() {
  const { can } = useAuth()
  const { data: provinces } = useProvinces(can('provinces.list'))
  const [provinceFilter, setProvinceFilter] = useState('')
  const provinceOptions = useMemo(() => toOptions(provinces), [provinces])

  return (
    <CrudPage<CityRecord>
      icon={Building2}
      title="شهرها"
      description="مدیریت شهرها؛ شهرهای اصلی ایران به‌صورت پیش‌فرض تعریف شده‌اند"
      entity="شهر"
      permission="cities"
      columns={columns}
      queryKey={queryKeys.cities}
      fetcher={(params) => citiesApi.page({ ...params, provinceId: provinceFilter || undefined })}
      filters={{ provinceFilter }}
      remove={citiesApi.remove}
      invalidateOnRemove={[queryKeys.provinces]}
      emptyTitle="شهری یافت نشد"
      emptyDescription="شهر جدید اضافه کنید یا فیلتر استان را تغییر دهید."
      activeFilterCount={provinceFilter ? 1 : 0}
      onClearFilters={() => setProvinceFilter('')}
      filterPanel={
        provinces && (
          <SearchableSelect
            label="استان"
            size="compact"
            options={provinceOptions}
            value={provinceFilter}
            onChange={setProvinceFilter}
            allLabel="همه استان‌ها"
            searchPlaceholder="جستجوی استان..."
          />
        )
      }
      renderForm={(props) => <CityForm {...props} defaultProvinceId={provinceFilter} />}
    />
  )
}
