import { useMemo } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { KeyRound } from 'lucide-react'
import { getErrorMessage } from '@/api/client'
import { rolesApi } from '@/api/services'
import { PermissionAssigner, type AssignableItem } from '@/components/access/PermissionAssigner'
import { ErrorState } from '@/components/ui/ErrorState'
import { PageHeader } from '@/components/ui/PageHeader'
import { useAuth } from '@/context/AuthContext'
import { queryKeys, usePermissions, useRoles } from '@/hooks/queries'
import { cn } from '@/lib/utils'
import type { RoleRecord } from '@/types'

const assignedIds = (role: RoleRecord) => role.permissionIds

const METHOD_STYLES: Record<string, string> = {
  GET: 'bg-info-soft text-info-fg',
  POST: 'bg-success-soft text-success-fg',
  PUT: 'bg-warning-soft text-warning-fg',
  PATCH: 'bg-warning-soft text-warning-fg',
  DELETE: 'bg-danger-soft text-danger-fg',
}

/** One screen for everything a role may do: sidebar menus and API operations are driven by the same permissions. */
export default function RolePermissionsPage() {
  const { can, user, refreshUser } = useAuth()
  const queryClient = useQueryClient()
  const roles = useRoles()
  const permissions = usePermissions()

  const items = useMemo<AssignableItem[] | undefined>(
    () =>
      permissions.data?.map((p) => ({
        id: p.id,
        title: p.title,
        group: p.group,
        meta: (
          <span dir="ltr" className="inline-flex items-center gap-1.5">
            {p.method && (
              <span className={cn('rounded px-1.5 py-0.5 text-[10px] font-bold', METHOD_STYLES[p.method] ?? 'bg-surface-2 text-muted')}>
                {p.method}
              </span>
            )}
            <code className="text-[11px] text-muted">{p.key}</code>
          </span>
        ),
      })),
    [permissions.data],
  )

  const mutation = useMutation({
    mutationFn: ({ role, ids }: { role: RoleRecord; ids: string[] }) => rolesApi.assignPermissions(role.id, ids),
    onSuccess: async (_data, { role }) => {
      toast.success(`دسترسی‌های نقش «${role.title}» با موفقیت ذخیره شد`)
      await queryClient.invalidateQueries({ queryKey: queryKeys.roles })
      // Refresh the current user's own menu and permissions if one of their roles changed.
      if (user?.roles.some((r) => r.id === role.id)) await refreshUser()
    },
    onError: (error) => toast.error(getErrorMessage(error)),
  })

  const error = roles.error ?? permissions.error

  return (
    <>
      <PageHeader
        icon={KeyRound}
        title="مجوزهای نقش‌ها"
        description="تعیین کنید هر نقش چه کارهایی می‌تواند انجام دهد؛ منوها، صفحه‌ها و دکمه‌ها بر اساس همین دسترسی‌ها نمایش داده می‌شوند و درخواست‌های بدون دسترسی با خطای ۴۰۳ رد می‌شوند"
      />
      {error ? (
        <div className="rounded-2xl border border-line bg-surface shadow-card">
          <ErrorState error={error} onRetry={() => void Promise.all([roles.refetch(), permissions.refetch()])} />
        </div>
      ) : (
        <PermissionAssigner
          roles={roles.data}
          items={items}
          loading={roles.isLoading || permissions.isLoading}
          assignedIds={assignedIds}
          itemsLabel="دسترسی‌های"
          canSave={can('roles.assignPermissions')}
          saving={mutation.isPending}
          onSave={(role, ids) => mutation.mutateAsync({ role, ids })}
        />
      )}
    </>
  )
}
