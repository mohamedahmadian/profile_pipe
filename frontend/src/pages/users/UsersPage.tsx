import { useMemo, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Pencil, Plus, ShieldPlus, Trash2, Users } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { getErrorMessage } from '@/api/client'
import { usersApi } from '@/api/services'
import { AssignRolesModal } from '@/components/access/AssignRolesModal'
import { DataTable, type Column } from '@/components/table/DataTable'
import { Button } from '@/components/ui/Button'
import { Avatar } from '@/components/ui/Card'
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
import { assetUrl } from '@/lib/utils'
import type { UserRecord } from '@/types'
import { UserFormModal } from './UserFormModal'

export default function UsersPage() {
  const { can, user: me } = useAuth()
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const [assigning, setAssigning] = useState<UserRecord | null>(null)
  const {
    query: { isLoading, isError, error, refetch },
    rows: data,
    server,
  } = usePagedTable<UserRecord>({ queryKey: queryKeys.users, fetcher: usersApi.page })
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<UserRecord | null>(null)
  const [deleting, setDeleting] = useState<UserRecord | null>(null)

  const deleteMutation = useMutation({
    mutationFn: (id: string) => usersApi.remove(id),
    onSuccess: () => {
      toast.success('کاربر با موفقیت حذف شد')
      void queryClient.invalidateQueries({ queryKey: queryKeys.users })
      void queryClient.invalidateQueries({ queryKey: queryKeys.roles })
      void queryClient.invalidateQueries({ queryKey: queryKeys.dashboard })
      setDeleting(null)
    },
    onError: (err) => {
      toast.error(getErrorMessage(err))
      setDeleting(null)
    },
  })

  const canCreate = can('users.create')
  const canUpdate = can('users.update')
  const canDelete = can('users.delete')
  const canView = can('users.view')
  const canAssign = can('users.assignRoles')

  const columns = useMemo<Column<UserRecord>[]>(
    () => [
      {
        key: 'fullName',
        header: 'کاربر',
        primary: true,
        value: (u) => u.fullName,
        cell: (u) => (
          <div className="flex items-center gap-3">
            <Avatar name={u.fullName} src={assetUrl(u.avatarUrl)} size={38} />
            <p className="truncate font-bold text-fg">{u.fullName}</p>
          </div>
        ),
      },
      {
        key: 'username',
        header: 'نام کاربری',
        value: (u) => u.username,
        cell: (u) => <span dir="ltr">{u.username}</span>,
      },
      {
        key: 'email',
        header: 'ایمیل',
        value: (u) => u.email,
        cell: (u) => (
          <span dir="ltr" className="inline-block text-start">
            {u.email}
          </span>
        ),
      },
      {
        key: 'phone',
        header: 'شماره تماس',
        value: (u) => u.phone ?? '',
        cell: (u) =>
          u.phone ? (
            <span dir="ltr" className="inline-block text-start">
              {u.phone}
            </span>
          ) : (
            <span className="text-muted">—</span>
          ),
      },
      {
        key: 'roles',
        header: 'نقش‌ها',
        value: (u) => u.roles.map((r) => r.title).join('، '),
        cell: (u) =>
          u.roles.length ? (
            <div className="flex flex-wrap gap-1 sm:justify-start">
              {u.roles.map((r) => (
                <Badge key={r.id} tone={r.name === 'admin' ? 'warning' : 'primary'}>
                  {r.title}
                </Badge>
              ))}
            </div>
          ) : (
            <span className="text-muted">بدون نقش</span>
          ),
      },
      {
        key: 'isActive',
        header: 'وضعیت',
        value: (u) => (u.isActive ? 'فعال' : 'غیرفعال'),
        cell: (u) => (
          <Badge tone={u.isActive ? 'success' : 'danger'} dot>
            {u.isActive ? 'فعال' : 'غیرفعال'}
          </Badge>
        ),
      },
      {
        key: 'createdAt',
        header: 'تاریخ ایجاد',
        value: (u) => formatJalaliDateTime(u.createdAt),
        sortValue: (u) => new Date(u.createdAt).getTime(),
        cell: (u) => <DateTimeCell value={u.createdAt} />,
      },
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
        icon={Users}
        title="مدیریت کاربران"
        description="افزودن، ویرایش و حذف کاربران سیستم و مشاهده وضعیت آن‌ها"
        actions={
          canCreate && (
            <Button icon={<Plus className="size-4" />} onClick={openCreate}>
              افزودن کاربر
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
          title="لیست کاربران"
          columns={columns}
          data={data}
          server={server}
          loading={isLoading}
          rowKey={(u) => u.id}
          onRowClick={canView ? (u) => navigate(`/users/${u.id}`) : undefined}
          searchPlaceholder="جستجو بر اساس نام، ایمیل، نقش..."
          emptyIcon={Users}
          emptyTitle="هنوز کاربری ثبت نشده است"
          emptyDescription="با افزودن اولین کاربر، لیست کاربران در اینجا نمایش داده می‌شود."
          emptyAction={
            canCreate && (
              <Button icon={<Plus className="size-4" />} onClick={openCreate}>
                افزودن کاربر
              </Button>
            )
          }
          rowActions={
            canUpdate || canDelete || canAssign
              ? (u) => (
                  <div className="flex items-center gap-1">
                    {canAssign && (
                      <IconButton label="اختصاص نقش" onClick={() => setAssigning(u)}>
                        <ShieldPlus className="size-[18px]" />
                      </IconButton>
                    )}
                    {canUpdate && (
                      <IconButton
                        label="ویرایش کاربر"
                        onClick={() => {
                          setEditing(u)
                          setFormOpen(true)
                        }}
                      >
                        <Pencil className="size-[18px]" />
                      </IconButton>
                    )}
                    {canDelete && (
                      <IconButton label="حذف کاربر" tone="danger" disabled={u.id === me?.id} onClick={() => setDeleting(u)}>
                        <Trash2 className="size-[18px]" />
                      </IconButton>
                    )}
                  </div>
                )
              : undefined
          }
        />
      )}

      <AssignRolesModal user={assigning} onClose={() => setAssigning(null)} />
      <UserFormModal open={formOpen} user={editing} onClose={() => setFormOpen(false)} />

      <ConfirmDialog
        open={Boolean(deleting)}
        title="حذف کاربر"
        message={
          <>
            آیا از حذف کاربر <strong className="text-fg">{deleting?.fullName}</strong> مطمئن هستید؟ این عمل قابل بازگشت نیست.
          </>
        }
        loading={deleteMutation.isPending}
        onCancel={() => setDeleting(null)}
        onConfirm={() => deleting && deleteMutation.mutate(deleting.id)}
      />
    </>
  )
}
