import type { ReactNode } from 'react'
import { useAuth } from '@/context/AuthContext'

interface CanProps {
  /** One permission key, or a list (all required, or any one with `mode="any"`). */
  permission: string | string[]
  mode?: 'all' | 'any'
  /** Rendered when access is denied (nothing by default). */
  fallback?: ReactNode
  children: ReactNode
}

/** Renders its children only when the current user holds the permission(s). Use for buttons and actions. */
export function Can({ permission, mode = 'all', fallback = null, children }: CanProps) {
  const { canAll, canAny } = useAuth()
  const keys = Array.isArray(permission) ? permission : [permission]
  return <>{(mode === 'any' ? canAny(keys) : canAll(keys)) ? children : fallback}</>
}
