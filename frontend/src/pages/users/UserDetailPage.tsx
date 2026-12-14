import { useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import axios from 'axios'
import { toast } from 'sonner'
import { ArrowRight, KeyRound, Mail, Pencil, Phone, ShieldCheck, ShieldPlus, Trash2, UserRound, UserX } from 'lucide-react'
import { getErrorMessage } from '@/api/client'
import { usersApi } from '@/api/services'
import { AssignRolesModal } from '@/components/access/AssignRolesModal'
import { SetPasswordModal } from '@/components/access/SetPasswordModal'
import { Button } from '@/components/ui/Button'
import { Avatar, Card, CardHeader } from '@/components/ui/Card'
import { DateTimeCell } from '@/components/ui/DateTimeCell'
import { ErrorState } from '@/components/ui/ErrorState'
import { Badge, EmptyState, Skeleton } from '@/components/ui/Feedback'
import { ConfirmDialog } from '@/components/ui/Modal'
import { PageHeader } from '@/components/ui/PageHeader'
import { useAuth } from '@/context/AuthContext'
import { queryKeys } from '@/hooks/queries'
import { assetUrl } from '@/lib/utils'
import { UserFormModal } from './UserFormModal'

function InfoRow({ icon, label, children }: { icon?: ReactNode; label: string; children: ReactNode }) {
  return (
    <div className="flex items-start gap-3 py-3">
      {icon && <span className="mt-0.5 text-muted">{icon}</span>}
      <dt className="w-32 shrink-0 text-[13px] text-muted">{label}</dt>
      <dd className="min-w-0 flex-1 break-words text-sm font-medium text-fg">{children}</dd>
    </div>
  )
}

export default function UserDetailPage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { can, user: me } = useAuth()
  const [editOpen, setEditOpen] = useState(false)
  const [assignOpen, setAssignOpen] = useState(false)
  const [passwordOpen, setPasswordOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)

  const { data: user, isLoading, isError, error, refetch } = useQuery({
    queryKey: [...queryKeys.users, id],
    queryFn: () => usersApi.get(id),
    retry: false,
  })

  const deleteMutation = useMutation({
    mutationFn: () => usersApi.remove(id),
    onSuccess: () => {
      toast.success('کاربر با موفقیت حذف شد')
      void queryClient.invalidateQueries({ queryKey: queryKeys.users })
      void queryClient.invalidateQueries({ queryKey: queryKeys.roles })
      void queryClient.invalidateQueries({ queryKey: queryKeys.dashboard })
      navigate('/users', { replace: true })
    },
    onError: (err) => {
      toast.error(getErrorMessage(err))
      setDeleteOpen(false)
    },
  })

  const backButton = (
    <Link to="/users">
      <Button variant="secondary" icon={<ArrowRight className="size-4" />}>
        بازگشت
      </Button>
    </Link>
  )

  if (isLoading) {
    return (
      <div className="space-y-6" aria-busy="true">
        <Skeleton className="h-24 rounded-2xl" />
        <div className="grid gap-6 lg:grid-cols-3">
          <Skeleton className="h-72 rounded-2xl" />
          <Skeleton className="h-72 rounded-2xl lg:col-span-2" />
        </div>
      </div>
    )
  }

  if (isError || !user) {
    const notFound = axios.isAxiosError(error) && error.response?.status === 404
    return (
      <>
        <PageHeader icon={UserRound} title="جزئیات کاربر" actions={backButton} />
        <Card>
          {notFound ? (
            <EmptyState icon={UserX} title="کاربر یافت نشد" description="این کاربر وجود ندارد یا حذف شده است." />
          ) : (
            <ErrorState error={error} onRetry={() => void refetch()} />
          )}
        </Card>
      </>
    )
  }

  const isSelf = user.id === me?.id
  // The edit form's cached list item shape matches the detail response.
  return (
    <>
      <PageHeader
        icon={UserRound}
        title={user.fullName}
        description={`جزئیات حساب کاربری @${user.username}`}
        actions={
          <>
            {backButton}
            {can('users.assignRoles') && (
              <Button variant="soft" icon={<ShieldPlus className="size-4" />} onClick={() => setAssignOpen(true)}>
                اختصاص نقش
              </Button>
            )}
            {can('users.password') && (
              <Button variant="soft" icon={<KeyRound className="size-4" />} onClick={() => setPasswordOpen(true)}>
                تغییر رمز عبور
              </Button>
            )}
            {can('users.update') && (
              <Button icon={<Pencil className="size-4" />} onClick={() => setEditOpen(true)}>
                ویرایش
              </Button>
            )}
            {can('users.delete') && (
              <Button variant="danger" icon={<Trash2 className="size-4" />} disabled={isSelf} onClick={() => setDeleteOpen(true)}>
                حذف
              </Button>
            )}
          </>
        }
      />

      <div className="grid items-start gap-6 lg:grid-cols-3">
        <Card className="p-6 text-center">
          <Avatar name={user.fullName} src={assetUrl(user.avatarUrl)} size={104} className="mx-auto" />
          <h2 className="mt-4 text-lg font-extrabold text-fg">{user.fullName}</h2>
          <p dir="ltr" className="text-sm text-muted">
            @{user.username}
          </p>
          <div className="mt-3 flex justify-center">
            <Badge tone={user.isActive ? 'success' : 'danger'} dot>
              {user.isActive ? 'حساب فعال' : 'حساب غیرفعال'}
            </Badge>
          </div>
        </Card>

        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader title="اطلاعات حساب" icon={<UserRound className="size-5" />} />
            <dl className="divide-y divide-line px-5">
              <InfoRow icon={<Mail className="size-4" />} label="ایمیل">
                <span dir="ltr" className="inline-block">
                  {user.email}
                </span>
              </InfoRow>
              <InfoRow icon={<Phone className="size-4" />} label="شماره تماس">
                {user.phone ? (
                  <span dir="ltr" className="inline-block">
                    {user.phone}
                  </span>
                ) : (
                  <span className="text-muted">ثبت نشده</span>
                )}
              </InfoRow>
              <InfoRow label="تاریخ ایجاد">
                <DateTimeCell value={user.createdAt} />
              </InfoRow>
              <InfoRow label="آخرین ویرایش">
                <DateTimeCell value={user.updatedAt} />
              </InfoRow>
            </dl>
          </Card>

          <Card>
            <CardHeader title="نقش‌ها" description="دسترسی کاربر مجموع دسترسی این نقش‌هاست" icon={<ShieldCheck className="size-5" />} />
            {user.roles.length === 0 ? (
              <EmptyState icon={ShieldCheck} title="نقشی اختصاص داده نشده است" className="py-8" />
            ) : (
              <ul className="grid gap-3 p-5 sm:grid-cols-2">
                {user.roles.map((role) => {
                  const body = (
                    <>
                      <span className="flex items-center gap-2">
                        <span className="font-bold text-fg">{role.title}</span>
                        <Badge tone={role.name === 'admin' ? 'warning' : 'primary'}>{role.name}</Badge>
                      </span>
                    </>
                  )
                  return (
                    <li key={role.id}>
                      {can('roles.list') ? (
                        <Link to={`/roles/${role.id}`} className="block rounded-xl border border-line bg-surface-2/60 p-3.5 transition hover:border-primary/50 hover:bg-primary-soft/40">
                          {body}
                        </Link>
                      ) : (
                        <div className="rounded-xl border border-line bg-surface-2/60 p-3.5">{body}</div>
                      )}
                    </li>
                  )
                })}
              </ul>
            )}
          </Card>
        </div>
      </div>

      <UserFormModal open={editOpen} user={user} onClose={() => setEditOpen(false)} />
      <AssignRolesModal user={assignOpen ? user : null} onClose={() => setAssignOpen(false)} />
      <SetPasswordModal
        open={passwordOpen}
        onClose={() => setPasswordOpen(false)}
        title="تغییر رمز عبور کاربر"
        accountName={`${user.fullName} (@${user.username})`}
        phone={user.phone}
        save={(body) => usersApi.setPassword(user.id, body)}
      />
      <ConfirmDialog
        open={deleteOpen}
        title="حذف کاربر"
        message={
          <>
            آیا از حذف کاربر <strong className="text-fg">{user.fullName}</strong> مطمئن هستید؟ این عمل قابل بازگشت نیست.
          </>
        }
        loading={deleteMutation.isPending}
        onCancel={() => setDeleteOpen(false)}
        onConfirm={() => deleteMutation.mutate()}
      />
    </>
  )
}
