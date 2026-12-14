import { useAuth } from '@/context/AuthContext'

/** True for customer-panel accounts (buyers); super admins and staff roles are never buyers. */
export function useIsBuyer() {
  const { user, can } = useAuth()
  return Boolean(user && !user.isAdmin && can('portal.access'))
}
