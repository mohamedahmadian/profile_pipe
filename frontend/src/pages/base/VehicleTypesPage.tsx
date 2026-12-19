import { Controller } from 'react-hook-form'
import { z } from 'zod'
import { Car } from 'lucide-react'
import { vehicleTypesApi } from '@/api/services'
import { CrudFormModal } from '@/components/crud/CrudFormModal'
import { CrudPage } from '@/components/crud/CrudPage'
import type { Column } from '@/components/table/DataTable'
import { Badge } from '@/components/ui/Feedback'
import { Input, Switch } from '@/components/ui/Field'
import { queryKeys } from '@/hooks/queries'
import { requiredText } from '@/lib/validation'
import type { VehicleTypeRecord } from '@/types'
import { ActiveSwitchRow, StatusBadge } from './shared'

const schema = z.object({
  name: requiredText('نام نوع خودرو', 60),
  isDefault: z.boolean(),
  isActive: z.boolean(),
})
type FormValues = z.infer<typeof schema>

const toValues = (t: VehicleTypeRecord | null): FormValues => ({
  name: t?.name ?? '',
  isDefault: t?.isDefault ?? false,
  isActive: t?.isActive ?? true,
})

const columns: Column<VehicleTypeRecord>[] = [
  { key: 'name', header: 'نام نوع خودرو', primary: true, value: (t) => t.name, cell: (t) => <span className="font-bold text-fg">{t.name}</span> },
  {
    key: 'isDefault',
    header: 'پیش‌فرض',
    value: (t) => (t.isDefault ? 'بله' : 'خیر'),
    cell: (t) => (t.isDefault ? <Badge tone="primary">پیش‌فرض فرم راننده</Badge> : <span className="text-muted">—</span>),
  },
  { key: 'isActive', header: 'وضعیت', value: (t) => (t.isActive ? 'فعال' : 'غیرفعال'), cell: (t) => <StatusBadge active={t.isActive} /> },
]

export default function VehicleTypesPage() {
  return (
    <CrudPage<VehicleTypeRecord>
      icon={Car}
      title="انواع خودرو"
      description="فهرست انواع خودرو برای فرم ثبت و ویرایش راننده؛ یک مورد به‌صورت پیش‌فرض انتخاب می‌شود"
      entity="نوع خودرو"
      permission="vehicle-types"
      columns={columns}
      queryKey={queryKeys.vehicleTypes}
      fetcher={vehicleTypesApi.page}
      remove={vehicleTypesApi.remove}
      deleteHint="نوع خودروی پیش‌فرض قابل حذف نیست."
      renderForm={(props) => (
        <CrudFormModal<FormValues, VehicleTypeRecord>
          {...props}
          entity="نوع خودرو"
          schema={schema}
          getValues={toValues}
          save={(v, t) => (t ? vehicleTypesApi.update(t.id, v) : vehicleTypesApi.create(v))}
          invalidate={[queryKeys.vehicleTypes]}
        >
          {({ register, control, formState: { errors } }) => (
            <>
              <Input label="نام نوع خودرو" required placeholder="مثلاً تریلی، ده‌چرخ" error={errors.name?.message} {...register('name')} />
              <div className="flex items-center justify-between rounded-xl border border-line bg-surface-2 px-4 py-3">
                <div>
                  <p className="text-sm font-medium text-fg">پیش‌فرض فرم راننده</p>
                  <p className="text-xs text-muted">هنگام ثبت راننده جدید، این مورد از قبل انتخاب می‌شود</p>
                </div>
                <Controller
                  control={control}
                  name="isDefault"
                  render={({ field }) => <Switch checked={Boolean(field.value)} onChange={field.onChange} label="پیش‌فرض بودن" />}
                />
              </div>
              <ActiveSwitchRow control={control} name="isActive" />
            </>
          )}
        </CrudFormModal>
      )}
    />
  )
}
