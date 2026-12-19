import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { History, IdCard, Pencil, Phone, Plus, Trash2, Truck } from 'lucide-react'
import { getErrorMessage } from '@/api/client'
import { portalApi } from '@/api/services'
import { SavedDriverModal } from '@/components/orders/DriverModals'
import { DataTable, type Column } from '@/components/table/DataTable'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { ErrorState } from '@/components/ui/ErrorState'
import { EmptyState, Skeleton } from '@/components/ui/Feedback'
import { IconButton } from '@/components/ui/IconButton'
import { ConfirmDialog } from '@/components/ui/Modal'
import { PageHeader } from '@/components/ui/PageHeader'
import { queryKeys } from '@/hooks/queries'
import { useMediaQuery } from '@/hooks/useMediaQuery'
import { formatNumber } from '@/lib/format'
import type { SavedDriver } from '@/types'

const columns: Column<SavedDriver>[] = [
  { key: 'name', header: 'راننده', primary: true, value: (d) => d.name, cell: (d) => <span className="font-bold text-fg">{d.name}</span> },
  { key: 'plate', header: 'پلاک', value: (d) => d.plate, cell: (d) => <span dir="ltr" className="font-bold tabular-nums">{d.plate}</span> },
  { key: 'phone', header: 'موبایل', value: (d) => d.phone, cell: (d) => <span dir="ltr">{d.phone}</span> },
  { key: 'nationalId', header: 'کد ملی', value: (d) => d.nationalId ?? '—', cell: (d) => (d.nationalId ? <span dir="ltr">{d.nationalId}</span> : <span className="text-muted">—</span>) },
  { key: 'vehicleType', header: 'نوع خودرو', value: (d) => d.vehicleType ?? '—' },
  {
    key: 'tripCount',
    header: 'تعداد حمل بار',
    value: (d) => d.tripCount ?? 0,
    cell: (d) => <span className="font-bold tabular-nums text-fg">{formatNumber(d.tripCount ?? 0)}</span>,
  },
]

export default function PortalDriversPage() {
  const wide = useMediaQuery('(min-width: 1280px)')
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [editing, setEditing] = useState<SavedDriver | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [removing, setRemoving] = useState<SavedDriver | null>(null)
  const { data, isLoading, error, refetch } = useQuery({ queryKey: [...queryKeys.portal, 'drivers'], queryFn: portalApi.drivers })

  const remove = useMutation({
    mutationFn: (driver: SavedDriver) => portalApi.removeDriver(driver.id),
    onSuccess: () => {
      toast.success('راننده از لیست حذف شد')
      setRemoving(null)
      void queryClient.invalidateQueries({ queryKey: [...queryKeys.portal, 'drivers'] })
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  })

  const openForm = (driver: SavedDriver | null) => {
    setEditing(driver)
    setFormOpen(true)
  }

  const openHistory = (driver: SavedDriver) => navigate(`/portal/drivers/${driver.id}/history`)

  return (
    <>
      <PageHeader
        icon={Truck}
        title="رانندگان من"
        description="رانندگان ذخیره‌شده؛ هنگام معرفی راننده برای سفارش می‌توانید از این لیست انتخاب کنید"
        actions={
          <Button icon={<Plus className="size-4" />} onClick={() => openForm(null)} className="max-sm:w-full">
            افزودن راننده
          </Button>
        }
      />

      {error ? (
        <ErrorState error={error} onRetry={() => void refetch()} />
      ) : wide ? (
        <DataTable<SavedDriver>
          title="رانندگان من"
          columns={columns}
          data={data}
          rowKey={(d) => d.id}
          loading={isLoading}
          onRowClick={(d) => openForm(d)}
          searchPlaceholder="نام، پلاک یا موبایل..."
          emptyIcon={Truck}
          emptyTitle="راننده‌ای ذخیره نشده"
          emptyDescription="رانندگان همیشگی خود را اضافه کنید تا هنگام ثبت سفارش سریع‌تر انتخاب شوند."
          emptyAction={
            <Button icon={<Plus className="size-4" />} onClick={() => openForm(null)}>
              افزودن راننده
            </Button>
          }
          rowActions={(d) => (
            <div className="flex items-center gap-1">
              <Button size="sm" variant="outline" icon={<History className="size-3.5" />} onClick={() => openHistory(d)}>
                تاریخچه حمل بار
              </Button>
              <IconButton label="ویرایش راننده" onClick={() => openForm(d)}>
                <Pencil className="size-4" />
              </IconButton>
              <IconButton label="حذف راننده" onClick={() => setRemoving(d)}>
                <Trash2 className="size-4 text-danger" />
              </IconButton>
            </div>
          )}
        />
      ) : isLoading ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-28 rounded-2xl" />
          ))}
        </div>
      ) : !data || data.length === 0 ? (
        <Card>
          <EmptyState
            icon={Truck}
            title="راننده‌ای ذخیره نشده"
            description="رانندگان همیشگی خود را اضافه کنید تا هنگام ثبت سفارش سریع‌تر انتخاب شوند."
            action={
              <Button icon={<Plus className="size-4" />} onClick={() => openForm(null)}>
                افزودن راننده
              </Button>
            }
          />
        </Card>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {data.map((d) => (
            <li key={d.id}>
              <div
                role="button"
                tabIndex={0}
                onClick={() => openForm(d)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    openForm(d)
                  }
                }}
                className="cursor-pointer rounded-2xl border border-line bg-surface p-4 shadow-card transition hover:border-primary/50 hover:bg-primary-soft/40"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-[15px] font-bold text-fg">{d.name}</p>
                    <p className="text-xs text-muted">{d.vehicleType || 'نوع خودرو ثبت نشده'}</p>
                  </div>
                  <div className="flex shrink-0 gap-1" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
                    <IconButton label="ویرایش راننده" onClick={() => openForm(d)}>
                      <Pencil className="size-4" />
                    </IconButton>
                    <IconButton label="حذف راننده" onClick={() => setRemoving(d)}>
                      <Trash2 className="size-4 text-danger" />
                    </IconButton>
                  </div>
                </div>
                <dl className="mt-3 space-y-1.5 text-[13px]">
                  <div className="flex items-center gap-2">
                    <Truck className="size-4 text-muted" aria-hidden />
                    <dt className="sr-only">پلاک</dt>
                    <dd dir="ltr" className="font-bold tabular-nums text-fg">{d.plate}</dd>
                  </div>
                  <div className="flex items-center gap-2">
                    <Phone className="size-4 text-muted" aria-hidden />
                    <dt className="sr-only">موبایل</dt>
                    <dd dir="ltr">{d.phone}</dd>
                  </div>
                  {d.nationalId && (
                    <div className="flex items-center gap-2">
                      <IdCard className="size-4 text-muted" aria-hidden />
                      <dt className="sr-only">کد ملی</dt>
                      <dd dir="ltr">{d.nationalId}</dd>
                    </div>
                  )}
                  <div className="flex items-center gap-2">
                    <History className="size-4 text-muted" aria-hidden />
                    <dt className="text-muted">تعداد حمل بار</dt>
                    <dd className="font-bold tabular-nums text-fg">{formatNumber(d.tripCount ?? 0)}</dd>
                  </div>
                </dl>
                <div className="mt-3" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
                  <Button size="sm" variant="outline" icon={<History className="size-3.5" />} className="w-full" onClick={() => openHistory(d)}>
                    تاریخچه حمل بار
                  </Button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      <SavedDriverModal open={formOpen} driver={editing} onClose={() => setFormOpen(false)} />
      <ConfirmDialog
        open={Boolean(removing)}
        title="حذف راننده"
        message={removing ? `«${removing.name}» از لیست رانندگان شما حذف شود؟ سفارش‌های قبلی تغییری نمی‌کنند.` : ''}
        loading={remove.isPending}
        onCancel={() => setRemoving(null)}
        onConfirm={() => removing && remove.mutate(removing)}
      />
    </>
  )
}
