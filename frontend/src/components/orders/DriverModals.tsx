import { useEffect, useMemo, useState } from 'react'
import { useForm, type Control, type FieldErrors, type Resolver, type UseFormRegister } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { z } from 'zod'
import { Check, Search, Truck, UserPlus } from 'lucide-react'
import { getErrorMessage } from '@/api/client'
import { ordersApi, portalApi, portalOrdersApi, type DriverPayload } from '@/api/services'
import { Button } from '@/components/ui/Button'
import { Skeleton } from '@/components/ui/Feedback'
import { Input } from '@/components/ui/Field'
import { Modal } from '@/components/ui/Modal'
import { SearchableSelectField, toOptions } from '@/components/ui/SearchableSelect'
import { queryKeys, useVehicleTypes } from '@/hooks/queries'
import { cn } from '@/lib/utils'
import { mobileRule, optionalDigits, optionalText, plateRule, requiredSelect, requiredText } from '@/lib/validation'
import type { OrderDetail, OrderDriverRecord, SavedDriver, VehicleTypeRecord } from '@/types'
import { ORDER_KEYS } from './keys'

/** Sentinel value of the "سایر" option; the typed name is stored on the driver. */
export const OTHER_VEHICLE_TYPE = '__other__'

export const driverSchema = z
  .object({
    name: requiredText('نام راننده', 100),
    nationalId: optionalDigits('کد ملی راننده', 10, 10),
    phone: mobileRule,
    plate: plateRule,
    vehicleTypeKey: requiredSelect('نوع خودرو را انتخاب کنید'),
    vehicleTypeOther: optionalText(60),
  })
  .superRefine((v, ctx) => {
    if (v.vehicleTypeKey === OTHER_VEHICLE_TYPE && !v.vehicleTypeOther) {
      ctx.addIssue({ code: 'custom', path: ['vehicleTypeOther'], message: 'نوع خودرو را وارد کنید' })
    }
  })
export type DriverValues = z.infer<typeof driverSchema>

export const toDriverPayload = (v: DriverValues, types: VehicleTypeRecord[]): DriverPayload => ({
  name: v.name,
  nationalId: v.nationalId || null,
  phone: v.phone,
  plate: v.plate,
  vehicleType:
    v.vehicleTypeKey === OTHER_VEHICLE_TYPE
      ? v.vehicleTypeOther || null
      : (types.find((t) => t.id === v.vehicleTypeKey)?.name ?? null),
})

export function driverFormDefaults(
  driver: Pick<SavedDriver, 'name' | 'nationalId' | 'phone' | 'plate' | 'vehicleType'> | null,
  types: VehicleTypeRecord[],
): DriverValues {
  const fallback = types.find((t) => t.isDefault)?.id ?? types[0]?.id ?? OTHER_VEHICLE_TYPE
  if (!driver) return { name: '', nationalId: '', phone: '', plate: '', vehicleTypeKey: fallback, vehicleTypeOther: '' }
  const match = driver.vehicleType ? types.find((t) => t.name === driver.vehicleType) : undefined
  return {
    name: driver.name,
    nationalId: driver.nationalId ?? '',
    phone: driver.phone,
    plate: driver.plate,
    vehicleTypeKey: match?.id ?? (driver.vehicleType ? OTHER_VEHICLE_TYPE : fallback),
    vehicleTypeOther: match ? '' : (driver.vehicleType ?? ''),
  }
}

export function DriverFields({
  register,
  control,
  errors,
  vehicleTypeKey,
  types,
}: {
  register: UseFormRegister<DriverValues>
  control: Control<DriverValues>
  errors: FieldErrors<DriverValues>
  vehicleTypeKey: string
  types: VehicleTypeRecord[]
}) {
  const ltr = { dir: 'ltr' as const, className: 'text-start' }
  const options = [...toOptions(types), { value: OTHER_VEHICLE_TYPE, label: 'سایر' }]
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Input label="نام و نام خانوادگی راننده" required autoComplete="off" error={errors.name?.message} {...register('name')} />
      <Input label="شماره موبایل راننده" required inputMode="tel" placeholder="09123456789" error={errors.phone?.message} {...ltr} {...register('phone')} />
      <Input label="شماره پلاک" required autoComplete="off" placeholder="مثلاً 12 ب 345 ایران 11" error={errors.plate?.message} {...register('plate')} />
      <Input label="کد ملی راننده" inputMode="numeric" error={errors.nationalId?.message} {...ltr} {...register('nationalId')} />
      <SearchableSelectField
        control={control}
        name="vehicleTypeKey"
        label="نوع خودرو"
        required
        options={options}
        placeholder="انتخاب کنید..."
        searchPlaceholder="جستجوی نوع خودرو..."
        wrapperClassName="sm:col-span-2"
      />
      {vehicleTypeKey === OTHER_VEHICLE_TYPE && (
        <Input
          label="نوع خودرو (سایر)"
          required
          placeholder="نوع خودرو را بنویسید"
          wrapperClassName="sm:col-span-2"
          error={errors.vehicleTypeOther?.message}
          {...register('vehicleTypeOther')}
        />
      )}
    </div>
  )
}

export const emptyDriver: DriverValues = { name: '', nationalId: '', phone: '', plate: '', vehicleTypeKey: '', vehicleTypeOther: '' }

/** Form with its own submit button, used inside the dialogs below. */
function NewDriverForm({
  onSubmit,
  loading,
  submitLabel,
  onCancel,
  driver = null,
}: {
  onSubmit: (payload: DriverPayload) => void
  loading: boolean
  submitLabel: string
  onCancel: () => void
  driver?: Pick<SavedDriver, 'name' | 'nationalId' | 'phone' | 'plate' | 'vehicleType'> | null
}) {
  const { data: types, isLoading } = useVehicleTypes()
  const list = types ?? []
  const form = useForm<DriverValues>({
    resolver: zodResolver(driverSchema) as unknown as Resolver<DriverValues>,
    defaultValues: emptyDriver,
  })
  const vehicleTypeKey = form.watch('vehicleTypeKey')

  useEffect(() => {
    if (!types) return
    form.reset(driverFormDefaults(driver, types))
  }, [types, driver, form])

  if (isLoading) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-11 rounded-xl" />
        <Skeleton className="h-11 rounded-xl" />
        <Skeleton className="h-11 rounded-xl" />
      </div>
    )
  }

  return (
    <form
      noValidate
      onSubmit={form.handleSubmit((values) => onSubmit(toDriverPayload(values, list)))}
      className="space-y-4"
    >
      <DriverFields
        register={form.register}
        control={form.control}
        errors={form.formState.errors}
        vehicleTypeKey={vehicleTypeKey}
        types={list}
      />
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button variant="secondary" onClick={onCancel} disabled={loading}>
          انصراف
        </Button>
        <Button type="submit" loading={loading} icon={<UserPlus className="size-4" />}>
          {submitLabel}
        </Button>
      </div>
    </form>
  )
}

/** Add / edit one driver of the buyer's own list ("رانندگان من"). */
export function SavedDriverModal({ open, onClose, driver }: { open: boolean; onClose: () => void; driver: SavedDriver | null }) {
  const queryClient = useQueryClient()
  const mutation = useMutation({
    mutationFn: (payload: DriverPayload) => (driver ? portalApi.updateDriver(driver.id, payload) : portalApi.createDriver(payload)),
    onSuccess: () => {
      toast.success(driver ? 'راننده ویرایش شد' : 'راننده به لیست شما اضافه شد')
      void queryClient.invalidateQueries({ queryKey: [...queryKeys.portal, 'drivers'] })
      onClose()
    },
    onError: (error) => toast.error(getErrorMessage(error)),
  })
  return (
    <Modal open={open} onClose={onClose} size="md" title={driver ? 'ویرایش راننده' : 'افزودن راننده'} dismissible={!mutation.isPending}>
      {open && (
        <NewDriverForm
          onSubmit={(payload) => mutation.mutate(payload)}
          loading={mutation.isPending}
          submitLabel={driver ? 'ذخیره تغییرات' : 'افزودن راننده'}
          onCancel={onClose}
          driver={driver}
        />
      )}
    </Modal>
  )
}

/** Correct a driver of an order before the drivers unit approves him (a rejected driver is sent for review again). */
export function EditOrderDriverModal({
  open,
  onClose,
  order,
  driver,
  mode,
}: {
  open: boolean
  onClose: () => void
  order: Pick<OrderDetail, 'id' | 'number'>
  driver: OrderDriverRecord | null
  mode: 'staff' | 'buyer'
}) {
  const queryClient = useQueryClient()
  const mutation = useMutation({
    mutationFn: (payload: DriverPayload) =>
      (mode === 'buyer' ? portalOrdersApi : ordersApi).updateDriver(order.id, driver!.id, payload),
    onSuccess: () => {
      toast.success('راننده ویرایش شد و در انتظار تایید واحد رانندگان است')
      for (const key of ORDER_KEYS) void queryClient.invalidateQueries({ queryKey: key })
      onClose()
    },
    onError: (error) => toast.error(getErrorMessage(error)),
  })
  return (
    <Modal
      open={open}
      onClose={onClose}
      size="md"
      title="ویرایش راننده"
      description={`سفارش شماره ${order.number.toLocaleString('fa-IR')} · پس از ذخیره، راننده دوباره در صف تایید واحد رانندگان قرار می‌گیرد`}
      dismissible={!mutation.isPending}
    >
      {open && driver && (
        <NewDriverForm
          onSubmit={(payload) => mutation.mutate(payload)}
          loading={mutation.isPending}
          submitLabel="ذخیره تغییرات"
          onCancel={onClose}
          driver={driver}
        />
      )}
    </Modal>
  )
}

interface AddProps {
  open: boolean
  onClose: () => void
  order: Pick<OrderDetail, 'id' | 'number' | 'drivers'>
  mode: 'staff' | 'buyer'
}

const matches = (d: SavedDriver, q: string) =>
  !q || [d.name, d.plate, d.phone, d.nationalId ?? '', d.customerName ?? ''].some((v) => v.toLowerCase().includes(q))

/**
 * "تعیین راننده": search the saved drivers and pick one or more, or add a brand-new driver.
 * A buyer only sees his own drivers; staff see the drivers of every customer.
 */
export function AddDriverModal({ open, onClose, order, mode }: AddProps) {
  const queryClient = useQueryClient()
  const buyer = mode === 'buyer'
  const [search, setSearch] = useState('')
  const [debounced, setDebounced] = useState('')
  const [selected, setSelected] = useState<string[]>([])
  const [creating, setCreating] = useState(false)

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(search.trim()), 300)
    return () => window.clearTimeout(timer)
  }, [search])

  const buyerQuery = useQuery({
    queryKey: [...queryKeys.portal, 'drivers'],
    queryFn: portalApi.drivers,
    enabled: open && buyer,
  })
  const staffQuery = useQuery({
    queryKey: [...queryKeys.orderDrivers, 'lookup', debounced],
    queryFn: () => ordersApi.savedDrivers(debounced),
    enabled: open && !buyer,
    placeholderData: keepPreviousData,
  })
  const isLoading = buyer ? buyerQuery.isLoading : staffQuery.isLoading
  const needle = search.trim().toLowerCase()
  const drivers = useMemo(
    () => (buyer ? (buyerQuery.data ?? []).filter((d) => matches(d, needle)) : (staffQuery.data ?? [])),
    [buyer, buyerQuery.data, staffQuery.data, needle],
  )

  const used = useMemo(
    () => new Set(order.drivers.filter((d) => d.status !== 'REJECTED').map((d) => `${d.plate}|${d.phone}`)),
    [order.drivers],
  )

  const api = buyer ? portalOrdersApi : ordersApi
  const close = () => {
    setSearch('')
    setDebounced('')
    setSelected([])
    setCreating(false)
    onClose()
  }
  const done = (message: string) => {
    toast.success(message)
    for (const key of ORDER_KEYS) void queryClient.invalidateQueries({ queryKey: key })
    close()
  }

  const addSaved = useMutation({
    mutationFn: async () => {
      for (const driverId of selected) await api.addDriver(order.id, { driverId })
    },
    onSuccess: () => done(`${selected.length.toLocaleString('fa-IR')} راننده تعیین شد و در انتظار تایید واحد رانندگان است`),
    onError: (error) => toast.error(getErrorMessage(error)),
  })
  const addNew = useMutation({
    mutationFn: (payload: DriverPayload) => api.addDriver(order.id, { driver: payload }),
    onSuccess: () => done('راننده تعیین شد و در انتظار تایید واحد رانندگان است'),
    onError: (error) => toast.error(getErrorMessage(error)),
  })
  const busy = addSaved.isPending || addNew.isPending

  return (
    <>
      <Modal
        open={open}
        onClose={close}
        size="md"
        title="تعیین راننده"
        description={`سفارش شماره ${order.number.toLocaleString('fa-IR')} · پس از تایید واحد رانندگان، راننده می‌تواند برای بارگیری مراجعه کند`}
        dismissible={!busy && !creating}
      >
        {open && (
          <div className="space-y-4">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
              <Input
                wrapperClassName="flex-1"
                aria-label="جستجوی راننده"
                placeholder={buyer ? 'جستجو در رانندگان من (نام، پلاک، موبایل)' : 'جستجوی راننده (نام، پلاک، موبایل، کد ملی، مشتری)'}
                startIcon={<Search className="size-4" />}
                autoComplete="off"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              <Button variant="soft" icon={<UserPlus className="size-4" />} onClick={() => setCreating(true)} disabled={busy}>
                افزودن راننده جدید
              </Button>
            </div>

            {isLoading ? (
              <div className="space-y-2">
                <Skeleton className="h-16 rounded-xl" />
                <Skeleton className="h-16 rounded-xl" />
              </div>
            ) : drivers.length === 0 ? (
              <p className="rounded-xl bg-surface-2 px-4 py-8 text-center text-[13px] leading-7 text-muted">
                {needle || debounced
                  ? 'راننده‌ای با این مشخصات پیدا نشد. می‌توانید با «افزودن راننده جدید» او را ثبت کنید.'
                  : 'هنوز راننده‌ای ثبت نشده است. با «افزودن راننده جدید» اولین راننده را ثبت کنید.'}
              </p>
            ) : (
              <ul className="max-h-[45dvh] space-y-2 overflow-y-auto pe-1">
                {drivers.map((driver) => {
                  const checked = selected.includes(driver.id)
                  const already = used.has(`${driver.plate}|${driver.phone}`)
                  return (
                    <li key={driver.id}>
                      <button
                        type="button"
                        aria-pressed={checked}
                        disabled={already}
                        onClick={() => setSelected((s) => (checked ? s.filter((id) => id !== driver.id) : [...s, driver.id]))}
                        className={cn(
                          'flex w-full items-center gap-3 rounded-xl border-2 p-3 text-start transition disabled:cursor-not-allowed disabled:opacity-50',
                          checked ? 'border-primary bg-primary-soft' : 'border-line bg-surface enabled:hover:border-primary/50',
                        )}
                      >
                        <span className={cn('flex size-10 shrink-0 items-center justify-center rounded-xl', checked ? 'bg-primary text-primary-fg' : 'bg-surface-2 text-muted')}>
                          {checked ? <Check className="size-5" aria-hidden /> : <Truck className="size-5" aria-hidden />}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-bold text-fg">{driver.name}</span>
                          <span className="block truncate text-xs text-muted">
                            پلاک {driver.plate} · <span dir="ltr">{driver.phone}</span>
                            {driver.vehicleType ? ` · ${driver.vehicleType}` : ''}
                          </span>
                          {driver.customerName && <span className="block truncate text-xs text-muted">مشتری: {driver.customerName}</span>}
                        </span>
                        {already && <span className="shrink-0 text-xs text-muted">قبلاً ثبت شده</span>}
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}

            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button variant="secondary" onClick={close} disabled={busy}>
                انصراف
              </Button>
              <Button disabled={selected.length === 0} loading={addSaved.isPending} onClick={() => addSaved.mutate()}>
                {selected.length ? `تعیین ${selected.length.toLocaleString('fa-IR')} راننده انتخاب‌شده` : 'یک راننده انتخاب کنید'}
              </Button>
            </div>
          </div>
        )}
      </Modal>

      <Modal
        open={open && creating}
        onClose={() => setCreating(false)}
        size="md"
        title="افزودن راننده جدید"
        description={buyer ? 'راننده در لیست «رانندگان من» ذخیره و برای این سفارش تعیین می‌شود' : `راننده برای مشتری این سفارش ذخیره و برای سفارش شماره ${order.number.toLocaleString('fa-IR')} تعیین می‌شود`}
        dismissible={!addNew.isPending}
      >
        {open && creating && (
          <NewDriverForm
            onSubmit={(payload) => addNew.mutate(payload)}
            loading={addNew.isPending}
            submitLabel="ثبت و تعیین راننده"
            onCancel={() => setCreating(false)}
          />
        )}
      </Modal>
    </>
  )
}
