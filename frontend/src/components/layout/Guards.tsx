import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { PageSkeleton } from '@/components/ui/Feedback'
import { useAuth } from '@/context/AuthContext'
import { ForbiddenPage } from '@/pages/StatusPages'

/** Redirects to /login when there is no session. */
export function RequireAuth({ children }: { children: ReactNode }) {
  const { user, initializing } = useAuth()
  const location = useLocation()

  if (initializing) {
    return (
      <div className="mx-auto max-w-5xl p-8">
        <PageSkeleton />
      </div>
    )
  }
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />
  return <>{children}</>
}

/**
 * Renders the page only when the user holds the permission(s); otherwise shows the 403 page
 * (buyers are sent to the portal dashboard instead).
 * `permission` accepts one key or a list (all required, or any one with `mode="any"`).
 */
export function ProtectedRoute({
  permission,
  mode = 'all',
  children,
}: {
  permission: string | string[]
  mode?: 'all' | 'any'
  children: ReactNode
}) {
  const { canAll, canAny } = useAuth()
  const keys = Array.isArray(permission) ? permission : [permission]
  return (mode === 'any' ? canAny(keys) : canAll(keys)) ? <>{children}</> : <ForbiddenPage />
}

/** Sends the user to the first menu they are allowed to open. */
export function HomeRedirect() {
  const { user } = useAuth()
  const first = user?.menus[0]
  return <Navigate to={first ? first.path : '/profile'} replace />
}
