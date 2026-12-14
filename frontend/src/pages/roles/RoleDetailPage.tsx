import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { ArrowRight, KeyRound, Lock, Pencil, ShieldCheck, ShieldOff, Trash2, Users } from 'lucide-react'
import { getErrorMessage } from '@/api/client'
import { rolesApi, usersApi } from '@/api/services'
import { Button } from '@/components/ui/Button'
import { Avatar, Card, CardHeader } from '@/components/ui/Card'
import { DateTimeCell } from '@/components/ui/DateTimeCell'
import { ErrorState } from '@/components/ui/ErrorState'
import { Badge, EmptyState, Skeleton } from '@/components/ui/Feedback'
import { ConfirmDialog } from '@/components/ui/Modal'
import { PageHeader } from '@/components/ui/PageHeader'
import { useAuth } from '@/context/AuthContext'
import { queryKeys, usePermissions, useRoles } from '@/hooks/queries'
import { assetUrl } from '@/lib/utils'
import { RoleFormModal } from './RoleFormModal'

export default function RoleDetailPage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { can } = useAuth()
  const [editOpen, setEditOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)

  const roles = useRoles()
  const permissions = usePermissions(can('permissions.list'))
  // Only the first 100 members are listed here; the role's total is shown in its header.
  const users = useQuery({
    queryKey: [...queryKeys.users, 'by-role', id],
    queryFn: () => usersApi.page({ page: 1, pageSize: 100, roleId: id, sortBy: 'fullName', sortDir: 'asc' }),
    enabled: can('users.list') && Boolean(id),
    placeholderData: keepPreviousData,
  })

  const role = roles.data?.find((r) => r.id === id)
  const isAdmin = role?.isSuperAdmin ?? false

  const rolePermissions = useMemo(
    () => permissions.data?.filter((p) => role?.permissionIds.includes(p.id)) ?? [],
    [permissions.data, role],
  )
  const permissionGroups = useMemo(() => {
    const map = new Map<string, typeof rolePermissions>()
    for (const p of rolePermissions) map.set(p.group, [...(map.get(p.group) ?? []), p])
    return [...map.entries()]
  }, [rolePermissions])
  const roleUsers = users.data?.items ?? []

  const deleteMutation = useMutation({
    mutationFn: () => rolesApi.remove(id),
    onSuccess: () => {
      toast.success('نقش با موفقیت حذف شد')
      void queryClient.invalidateQueries({ queryKey: queryKeys.roles })
      void queryClient.invalidateQueries({ queryKey: queryKeys.dashboard })
      navigate('/roles', { replace: true })
    },
    onError: (err) => {
      toast.error(getErrorMessage(err))
      setDeleteOpen(false)
    },
  })

  const backButton = (
    <Link to="/roles">
      <Button variant="secondary" icon={<ArrowRight className="size-4" />}>
        بازگشت
      </Button>
    </Link>
  )

  if (roles.isLoading) {
    return (
      <div className="space-y-6" aria-busy="true">
        <Skeleton className="h-24 rounded-2xl" />
        <div className="grid gap-6 lg:grid-cols-3">
          <Skeleton className="h-64 rounded-2xl" />
          <Skeleton className="h-64 rounded-2xl lg:col-span-2" />
        </div>
      </div>
    )
  }

  if (roles.isError || !role) {
    return (
      <>
        <PageHeader icon={ShieldCheck} title="جزئیات نقش" actions={backButton} />
        <Card>
          {roles.isError ? (
            <ErrorState error={roles.error} onRetry={() => void roles.refetch()} />
          ) : (
            <EmptyState icon={ShieldOff} title="نقش یافت نشد" description="این نقش وجود ندارد یا حذف شده است." />
          )}
        </Card>
      </>
    )
  }

  return (
    <>
      <PageHeader
        icon={ShieldCheck}
        title={role.title}
        description={role.description || 'بدون توضیحات'}
        actions={
          <>
            {backButton}
            {can('roles.update') && (
              <Button icon={<Pencil className="size-4" />} onClick={() => setEditOpen(true)}>
                ویرایش
              </Button>
            )}
            {can('roles.delete') && (
              <Button variant="danger" icon={<Trash2 className="size-4" />} disabled={role.isSystem} onClick={() => setDeleteOpen(true)}>
                حذف
              </Button>
            )}
          </>
        }
      />

      <div className="grid items-start gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader title="مشخصات نقش" icon={<ShieldCheck className="size-5" />} />
          <dl className="divide-y divide-line px-5 text-sm">
            <div className="flex justify-between gap-3 py-3">
              <dt className="text-muted">نام سیستمی</dt>
              <dd>
                <code dir="ltr" className="rounded-md bg-surface-2 px-2 py-0.5 text-xs">
                  {role.name}
                </code>
              </dd>
            </div>
            <div className="flex justify-between gap-3 py-3">
              <dt className="text-muted">نوع</dt>
              <dd>
                <Badge tone={role.isSystem ? 'info' : 'neutral'}>
                  {role.isSystem && <Lock className="size-3" aria-hidden />}
                  {role.isSystem ? 'پیش‌فرض سیستم' : 'سفارشی'}
                </Badge>
              </dd>
            </div>
            <div className="flex justify-between gap-3 py-3">
              <dt className="text-muted">تعداد کاربران</dt>
              <dd className="font-bold">{role.userCount.toLocaleString('fa-IR')}</dd>
            </div>
            <div className="flex justify-between gap-3 py-3">
              <dt className="text-muted">دسترسی‌های مجاز</dt>
              <dd className="font-bold">{isAdmin ? 'همه' : role.permissionIds.length.toLocaleString('fa-IR')}</dd>
            </div>
            <div className="flex items-center justify-between gap-3 py-3">
              <dt className="text-muted">تاریخ ایجاد</dt>
              <dd>
                <DateTimeCell value={role.createdAt} />
              </dd>
            </div>
          </dl>
        </Card>

        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader
              title="دسترسی‌های مجاز"
              icon={<KeyRound className="size-5" />}
              action={
                can('permissions.list') && (
                  <Link to="/role-permissions" className="text-xs font-medium text-primary hover:underline">
                    مدیریت دسترسی‌ها
                  </Link>
                )
              }
            />
            {isAdmin ? (
              <p className="p-5 text-sm text-muted">نقش مدیر همیشه به همه دسترسی‌ها (از جمله موارد جدید) دسترسی دارد.</p>
            ) : !can('permissions.list') ? (
              <p className="p-5 text-sm text-muted">
                این نقش {role.permissionIds.length.toLocaleString('fa-IR')} دسترسی دارد. برای مشاهده جزئیات به مجوز «لیست دسترسی‌ها» نیاز دارید.
              </p>
            ) : permissions.isLoading ? (
              <Skeleton className="m-5 h-16" />
            ) : permissionGroups.length === 0 ? (
              <EmptyState icon={KeyRound} title="دسترسی‌ای اختصاص داده نشده است" className="py-8" />
            ) : (
              <div className="space-y-4 p-5">
                {permissionGroups.map(([group, items]) => (
                  <div key={group}>
                    <h3 className="mb-2 text-[13px] font-bold text-fg">{group}</h3>
                    <ul className="flex flex-wrap gap-2">
                      {items.map((p) => (
                        <li key={p.id} className="rounded-lg bg-primary-soft px-2.5 py-1 text-xs font-medium text-primary">
                          {p.title}
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </Card>

          {can('users.list') && (
            <Card>
              <CardHeader title="کاربران این نقش" icon={<Users className="size-5" />} />
              {users.isLoading ? (
                <Skeleton className="m-5 h-16" />
              ) : roleUsers.length === 0 ? (
                <EmptyState icon={Users} title="کاربری با این نقش وجود ندارد" className="py-8" />
              ) : (
                <ul className="divide-y divide-line">
                  {roleUsers.map((u) => {
                    const content = (
                      <>
                        <Avatar name={u.fullName} src={assetUrl(u.avatarUrl)} size={36} />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-bold text-fg">{u.fullName}</p>
                          <p dir="ltr" className="truncate text-right text-xs text-muted">
                            {u.email}
                          </p>
                        </div>
                        <Badge tone={u.isActive ? 'success' : 'danger'} dot>
                          {u.isActive ? 'فعال' : 'غیرفعال'}
                        </Badge>
                      </>
                    )
                    return (
                      <li key={u.id}>
                        {can('users.view') ? (
                          <Link to={`/users/${u.id}`} className="flex items-center gap-3 px-5 py-3 transition hover:bg-primary-soft/40">
                            {content}
                          </Link>
                        ) : (
                          <div className="flex items-center gap-3 px-5 py-3">{content}</div>
                        )}
                      </li>
                    )
                  })}
                </ul>
              )}
            </Card>
          )}
        </div>
      </div>

      <RoleFormModal open={editOpen} role={role} onClose={() => setEditOpen(false)} />
      <ConfirmDialog
        open={deleteOpen}
        title="حذف نقش"
        message={
          <>
            آیا از حذف نقش <strong className="text-fg">{role.title}</strong> مطمئن هستید؟ دسترسی‌های اختصاص‌یافته به این نقش نیز حذف می‌شود.
          </>
        }
        loading={deleteMutation.isPending}
        onCancel={() => setDeleteOpen(false)}
        onConfirm={() => deleteMutation.mutate()}
      />
    </>
  )
}
