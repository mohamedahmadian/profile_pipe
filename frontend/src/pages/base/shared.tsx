import { Controller, type Control, type FieldValues, type Path } from 'react-hook-form'
import { Switch } from '@/components/ui/Field'
import { Badge } from '@/components/ui/Feedback'

export function StatusBadge({ active }: { active: boolean }) {
  return (
    <Badge tone={active ? 'success' : 'neutral'} dot>
      {active ? 'فعال' : 'غیرفعال'}
    </Badge>
  )
}

/** "Active / inactive" switch row used by all base-info forms. */
export function ActiveSwitchRow<T extends FieldValues>({ control, name }: { control: Control<T>; name: Path<T> }) {
  return (
    <div className="flex items-center justify-between rounded-xl border border-line bg-surface-2 px-4 py-3">
      <div>
        <p className="text-sm font-medium text-fg">وضعیت</p>
        <p className="text-xs text-muted">موارد غیرفعال همچنان ثبت می‌مانند اما فعال تلقی نمی‌شوند</p>
      </div>
      <Controller
        control={control}
        name={name}
        render={({ field }) => <Switch checked={Boolean(field.value)} onChange={field.onChange} label="فعال بودن" />}
      />
    </div>
  )
}
