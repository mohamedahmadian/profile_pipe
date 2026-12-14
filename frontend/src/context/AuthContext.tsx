import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { AUTH_LOGOUT_EVENT, tokenStore } from '@/api/client'
import { authApi, type RegisterPayload } from '@/api/services'
import type { MeUser } from '@/types'

interface AuthContextValue {
  user: MeUser | null
  /** True while the stored session is being verified on first load. */
  initializing: boolean
  login: (username: string, password: string) => Promise<MeUser>
  /** Creates a customer account (after the SMS code was confirmed) and signs in. */
  registerCustomer: (body: RegisterPayload) => Promise<MeUser>
  logout: () => Promise<void>
  setUser: (user: MeUser) => void
  /** Reloads the current user (roles, menus, permissions) from the server. */
  refreshUser: () => Promise<void>
  /** Checks a permission key (e.g. "users.create"). */
  can: (permission: string) => boolean
  /** True when the user holds at least one of the permissions. */
  canAny: (permissions: string[]) => boolean
  /** True when the user holds all of the permissions. */
  canAll: (permissions: string[]) => boolean
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const [user, setUser] = useState<MeUser | null>(null)
  const [initializing, setInitializing] = useState(() => Boolean(tokenStore.access))

  useEffect(() => {
    if (!tokenStore.access) return
    let cancelled = false
    authApi
      .me()
      .then((me) => !cancelled && setUser(me))
      .catch(() => tokenStore.clear())
      .finally(() => !cancelled && setInitializing(false))
    return () => {
      cancelled = true
    }
  }, [])

  const clearSession = useCallback(() => {
    tokenStore.clear()
    setUser(null)
    queryClient.clear()
  }, [queryClient])

  useEffect(() => {
    window.addEventListener(AUTH_LOGOUT_EVENT, clearSession)
    return () => window.removeEventListener(AUTH_LOGOUT_EVENT, clearSession)
  }, [clearSession])

  const login = useCallback(async (username: string, password: string) => {
    const result = await authApi.login({ username, password })
    tokenStore.set(result.accessToken, result.refreshToken)
    setUser(result.user)
    return result.user
  }, [])

  const registerCustomer = useCallback(async (body: RegisterPayload) => {
    const result = await authApi.register(body)
    tokenStore.set(result.accessToken, result.refreshToken)
    setUser(result.user)
    return result.user
  }, [])

  const logout = useCallback(async () => {
    try {
      await authApi.logout()
    } catch {
      /* the session is discarded locally regardless */
    }
    clearSession()
  }, [clearSession])

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      initializing,
      login,
      registerCustomer,
      logout,
      setUser,
      refreshUser: async () => {
        try {
          setUser(await authApi.me())
        } catch {
          /* a 401 is handled by the http interceptor */
        }
      },
      can: (permission) => Boolean(user && (user.isAdmin || user.permissions.includes(permission))),
      canAny: (permissions) => Boolean(user && (user.isAdmin || permissions.some((p) => user.permissions.includes(p)))),
      canAll: (permissions) => Boolean(user && (user.isAdmin || permissions.every((p) => user.permissions.includes(p)))),
    }),
    [user, initializing, login, registerCustomer, logout],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
