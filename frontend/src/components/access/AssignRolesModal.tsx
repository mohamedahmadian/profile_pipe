import { useEffect, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { getErrorMessage } from '@/api/client'
import { usersApi } from '@/api/services'
import { Button } from '@/components/ui/Button'
import { Skeleton } from '@/components/ui/Feedback'
import { Checkbox } from '@/components/ui/Field'
import { Modal } from '@/components/ui/Modal'
import { queryKeys, useRoles } from '@/hooks/queries'
import type { UserRecord } from '@/types'

/** Modal for choosing the roles of a single user. Used from several pages. */
export function AssignRolesModal({ user, onClose }: { user: UserRecord | null; onClose: () => void }) {
  const queryClient = useQueryClient()
  const { data: roles, isLoading } = useRoles()
  const [selected, setSelected] = useState<string[]>([])

  useEffect(() => {
    if (user) setSelected(user.roles.map((r) => r.id))
  }, [user])

  const mutation = useMutation({
    mutationFn: () => usersApi.assignRoles(user!.id, selected),
    onSuccess: () => {
      toast.success('نقش‌های کاربر با موفقیت به‌روزرسانی شد')
      void queryClient.invalidateQueries({ queryKey: queryKeys.users })
      void queryClient.invalidateQueries({ queryKey: queryKeys.roles })
      void queryClient.invalidateQueries({ queryKey: queryKeys.dashboard })
      onClose()
    },
    onError: (error) => toast.error(getErrorMessage(error)),
  })

  const toggle = (id: string, checked: boolean) => setSelected((prev) => (checked ? [...prev, id] : prev.filter((r) => r !== id)))

  return (
    <Modal
      open={Boolean(user)}
      onClose={onClose}
      title="اختصاص نقش به کاربر"
      description={user ? `نقش‌های «${user.fullName}» را انتخاب کنید.` : undefined}
      dismissible={!mutation.isPending}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={mutation.isPending}>
            انصراف
          </Button>
          <Button onClick={() => mutation.mutate()} loading={mutation.isPending}>
            ذخیره نقش‌ها
          </Button>
        </>
      }
    >
      {isLoading || !roles ? (
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-14" />
          ))}
        </div>
      ) : (
        <ul className="space-y-2.5">
          {roles.map((role) => (
            <li key={role.id} className="rounded-xl border border-line bg-surface-2/60 p-3.5 transition hover:border-primary/40">
              <Checkbox
                label={<span className="font-bold">{role.title}</span>}
                description={role.description ?? `نام سیستمی: ${role.name}`}
                checked={selected.includes(role.id)}
                onChange={(e) => toggle(role.id, e.target.checked)}
              />
            </li>
          ))}
        </ul>
      )}
    </Modal>
  )
}
