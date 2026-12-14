import { useMemo, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { useNavigate } from 'react-router-dom'
import { Lock, Pencil, Plus, ShieldCheck, Trash2 } from 'lucide-react'
import { getErrorMessage } from '@/api/client'
import { rolesApi } from '@/api/services'
import { DataTable, type Column } from '@/components/table/DataTable'
import { Button } from '@/components/ui/Button'
import { ErrorState } from '@/components/ui/ErrorState'
import { DateTimeCell } from '@/components/ui/DateTimeCell'
import { Badge } from '@/components/ui/Feedback'
import { IconButton } from '@/components/ui/IconButton'
import { ConfirmDialog } from '@/components/ui/Modal'
import { PageHeader } from '@/components/ui/PageHeader'
import { useAuth } from '@/context/AuthContext'
import { queryKeys } from '@/hooks/queries'
import { usePagedTable } from '@/hooks/useServerTable'
import { formatJalaliDateTime } from '@/lib/date'
import type { RoleRecord } from '@/types'
import { RoleFormModal } from './RoleFormModal'

export default function RolesPage() {
  const { can } = useAuth()
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const {
    query: { isLoading, isError, error, refetch },
    rows: data,
    server,
  } = usePagedTable<RoleRecord>({ queryKey: queryKeys.roles, fetcher: rolesApi.page })
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<RoleRecord | null>(null)
  const [deleting, setDeleting] = useState<RoleRecord | null>(null)

  const deleteMutation = useMutation({
    mutationFn: (id: string) => rolesApi.remove(id),
    onSuccess: () => {
      toast.success('نقش با موفقیت حذف شد')
      void queryClient.invalidateQueries({ queryKey: queryKeys.roles })
      void queryClient.invalidateQueries({ queryKey: queryKeys.dashboard })
      setDeleting(null)
    },
    onError: (err) => {
      toast.error(getErrorMessage(err))
      setDeleting(null)
    },
  })

  const canCreate = can('roles.create')
  const canUpdate = can('roles.update')
  const canDelete = can('roles.delete')

  const columns = useMemo<Column<RoleRecord>[]>(
    () => [
      {
        key: 'title',
        header: 'عنوان نقش',
        primary: true,
        value: (r) => r.title,
        cell: (r) => (
          <div className="flex items-center gap-2">
            <span className="font-bold text-fg">{r.title}</span>
            {r.isSystem && <Lock className="size-3.5 text-muted" aria-label="نقش سیستمی" />}
          </div>
        ),
      },
      {
        key: 'name',
        header: 'نام سیستمی',
        value: (r) => r.name,
        cell: (r) => (
          <code dir="ltr" className="rounded-md bg-surface-2 px-2 py-0.5 text-xs text-muted">
            {r.name}
          </code>
        ),
      },
      { key: 'description', header: 'توضیحات', value: (r) => r.description ?? '', cell: (r) => <span className="text-muted">{r.description || '—'}</span> },
      {
        key: 'isSystem',
        header: 'نوع',
        value: (r) => (r.isSystem ? 'پیش‌فرض سیستم' : 'سفارشی'),
        cell: (r) => <Badge tone={r.isSystem ? 'info' : 'neutral'}>{r.isSystem ? 'پیش‌فرض سیستم' : 'سفارشی'}</Badge>,
      },
      { key: 'userCount', header: 'تعداد کاربران', value: (r) => r.userCount, cell: (r) => <Badge tone="primary">{r.userCount.toLocaleString('fa-IR')}</Badge> },
      {
        key: 'permissions',
        header: 'دسترسی‌ها',
        value: (r) => (r.isSuperAdmin ? 'همه' : r.permissionIds.length),
        sortValue: (r) => (r.isSuperAdmin ? 9999 : r.permissionIds.length),
      },
      { key: 'createdAt', header: 'تاریخ ایجاد', value: (r) => formatJalaliDateTime(r.createdAt), sortValue: (r) => new Date(r.createdAt).getTime(), cell: (r) => <DateTimeCell value={r.createdAt} /> },
    ],
    [],
  )

  const openCreate = () => {
    setEditing(null)
    setFormOpen(true)
  }

  return (
    <>
      <PageHeader
        icon={ShieldCheck}
        title="مدیریت نقش‌ها"
        description="تعریف نقش‌های دسترسی؛ سپس دسترسی‌های (منوها و عملیات) مجاز هر نقش را مشخص کنید"
        actions={
          canCreate && (
            <Button icon={<Plus className="size-4" />} onClick={openCreate}>
              افزودن نقش
            </Button>
          )
        }
      />

      {isError ? (
        <div className="rounded-2xl border border-line bg-surface shadow-card">
          <ErrorState error={error} onRetry={() => void refetch()} />
        </div>
      ) : (
        <DataTable
          title="لیست نقش‌ها"
          columns={columns}
          data={data}
          server={server}
          loading={isLoading}
          rowKey={(r) => r.id}
          onRowClick={(r) => navigate(`/roles/${r.id}`)}
          searchPlaceholder="جستجو در نقش‌ها..."
          emptyIcon={ShieldCheck}
          emptyTitle="هنوز نقشی تعریف نشده است"
          emptyDescription="برای کنترل دسترسی کاربران، اولین نقش را ایجاد کنید."
          emptyAction={
            canCreate && (
              <Button icon={<Plus className="size-4" />} onClick={openCreate}>
                افزودن نقش
              </Button>
            )
          }
          rowActions={
            canUpdate || canDelete
              ? (r) => (
                  <div className="flex items-center gap-1">
                    {canUpdate && (
                      <IconButton
                        label="ویرایش نقش"
                        onClick={() => {
                          setEditing(r)
                          setFormOpen(true)
                        }}
                      >
                        <Pencil className="size-[18px]" />
                      </IconButton>
                    )}
                    {canDelete && (
                      <IconButton
                        label={r.isSystem ? 'نقش سیستمی قابل حذف نیست' : 'حذف نقش'}
                        tone="danger"
                        disabled={r.isSystem}
                        onClick={() => setDeleting(r)}
                      >
                        <Trash2 className="size-[18px]" />
                      </IconButton>
                    )}
                  </div>
                )
              : undefined
          }
        />
      )}

      <RoleFormModal open={formOpen} role={editing} onClose={() => setFormOpen(false)} />

      <ConfirmDialog
        open={Boolean(deleting)}
        title="حذف نقش"
        message={
          <>
            آیا از حذف نقش <strong className="text-fg">{deleting?.title}</strong> مطمئن هستید؟ دسترسی‌های اختصاص‌یافته به این نقش نیز حذف می‌شود.
          </>
        }
        loading={deleteMutation.isPending}
        onCancel={() => setDeleting(null)}
        onConfirm={() => deleting && deleteMutation.mutate(deleting.id)}
      />
    </>
  )
}
