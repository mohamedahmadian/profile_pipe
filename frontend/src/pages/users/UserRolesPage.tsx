import { useMemo, useState } from 'react'
import { ShieldCheck, ShieldPlus, UserCog } from 'lucide-react'
import { AssignRolesModal } from '@/components/access/AssignRolesModal'
import { DataTable, type Column } from '@/components/table/DataTable'
import { Avatar } from '@/components/ui/Card'
import { ErrorState } from '@/components/ui/ErrorState'
import { Badge } from '@/components/ui/Feedback'
import { IconButton } from '@/components/ui/IconButton'
import { PageHeader } from '@/components/ui/PageHeader'
import { usersApi } from '@/api/services'
import { useAuth } from '@/context/AuthContext'
import { queryKeys } from '@/hooks/queries'
import { usePagedTable } from '@/hooks/useServerTable'
import { assetUrl } from '@/lib/utils'
import type { UserRecord } from '@/types'

export default function UserRolesPage() {
  const { can } = useAuth()
  const {
    query: { isLoading, isError, error, refetch },
    rows: data,
    server,
  } = usePagedTable<UserRecord>({ queryKey: queryKeys.users, fetcher: usersApi.page })
  const [target, setTarget] = useState<UserRecord | null>(null)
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
            <div className="min-w-0">
              <p className="truncate font-bold text-fg">{u.fullName}</p>
              <p dir="ltr" className="truncate text-start text-xs text-muted">
                @{u.username}
              </p>
            </div>
          </div>
        ),
        exportable: true,
      },
      { key: 'username', header: 'نام کاربری', value: (u) => u.username, className: 'hidden md:table-cell', cell: (u) => <span dir="ltr">{u.username}</span> },
      {
        key: 'roles',
        header: 'نقش‌های فعلی',
        value: (u) => u.roles.map((r) => r.title).join('، '),
        cell: (u) =>
          u.roles.length ? (
            <div className="flex flex-wrap gap-1">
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
    ],
    [],
  )

  return (
    <>
      <PageHeader icon={UserCog} title="اختصاص نقش به کاربران" description="مشخص کنید هر کاربر چه نقش‌هایی دارد؛ دسترسی کاربر مجموع دسترسی نقش‌های اوست" />

      {isError ? (
        <div className="rounded-2xl border border-line bg-surface shadow-card">
          <ErrorState error={error} onRetry={() => void refetch()} />
        </div>
      ) : (
        <DataTable
          title="نقش‌های کاربران"
          columns={columns}
          data={data}
          server={server}
          loading={isLoading}
          rowKey={(u) => u.id}
          onRowClick={canAssign ? setTarget : undefined}
          searchPlaceholder="جستجوی کاربر یا نقش..."
          emptyIcon={ShieldCheck}
          emptyTitle="کاربری برای نمایش وجود ندارد"
          emptyDescription="ابتدا از بخش مدیریت کاربران، کاربر جدید ایجاد کنید."
          rowActions={
            canAssign
              ? (u) => (
                  <IconButton label="اختصاص نقش" onClick={() => setTarget(u)}>
                    <ShieldPlus className="size-[18px]" />
                  </IconButton>
                )
              : undefined
          }
        />
      )}

      <AssignRolesModal user={target} onClose={() => setTarget(null)} />
    </>
  )
}
