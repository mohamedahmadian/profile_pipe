import axios, { AxiosError, type InternalAxiosRequestConfig } from 'axios'
import { API_URL } from '@/lib/utils'
import type { ApiResponse } from '@/types'

const ACCESS_KEY = 'access_token'
const REFRESH_KEY = 'refresh_token'

export const tokenStore = {
  get access() {
    return localStorage.getItem(ACCESS_KEY)
  },
  get refresh() {
    return localStorage.getItem(REFRESH_KEY)
  },
  set(access: string, refresh: string) {
    localStorage.setItem(ACCESS_KEY, access)
    localStorage.setItem(REFRESH_KEY, refresh)
  },
  clear() {
    localStorage.removeItem(ACCESS_KEY)
    localStorage.removeItem(REFRESH_KEY)
  },
}

export const AUTH_LOGOUT_EVENT = 'auth:logout'

export const http = axios.create({ baseURL: API_URL, timeout: 20000 })

http.interceptors.request.use((config) => {
  const token = tokenStore.access
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

let refreshing: Promise<string | null> | null = null

async function refreshAccessToken(): Promise<string | null> {
  const refreshToken = tokenStore.refresh
  if (!refreshToken) return null
  try {
    const res = await axios.post<ApiResponse<{ accessToken: string; refreshToken: string }>>(
      `${API_URL}/auth/refresh`,
      { refreshToken },
    )
    const { accessToken, refreshToken: nextRefresh } = res.data.data
    tokenStore.set(accessToken, nextRefresh)
    return accessToken
  } catch {
    return null
  }
}

http.interceptors.response.use(
  (response) => response,
  async (error: AxiosError<ApiResponse<unknown>>) => {
    const original = error.config as (InternalAxiosRequestConfig & { _retry?: boolean }) | undefined
    const isAuthCall = original?.url?.includes('/auth/login') || original?.url?.includes('/auth/refresh')

    if (error.response?.status === 401 && original && !original._retry && !isAuthCall && tokenStore.refresh) {
      original._retry = true
      refreshing ??= refreshAccessToken().finally(() => {
        refreshing = null
      })
      const token = await refreshing
      if (token) {
        original.headers.Authorization = `Bearer ${token}`
        return http(original)
      }
      tokenStore.clear()
      window.dispatchEvent(new Event(AUTH_LOGOUT_EVENT))
    } else if (error.response?.status === 401 && !isAuthCall) {
      tokenStore.clear()
      window.dispatchEvent(new Event(AUTH_LOGOUT_EVENT))
    }

    return Promise.reject(error)
  },
)

/** Extracts a user-friendly message from any thrown error. */
export function getErrorMessage(error: unknown, fallback = 'خطایی رخ داد. لطفاً دوباره تلاش کنید') {
  if (axios.isAxiosError<ApiResponse<unknown>>(error)) {
    if (error.response?.data?.message) return error.response.data.message
    if (error.code === 'ERR_NETWORK') return 'ارتباط با سرور برقرار نشد'
    if (error.code === 'ECONNABORTED') return 'زمان پاسخ‌گویی سرور به پایان رسید'
  }
  if (error instanceof Error && error.message) return error.message
  return fallback
}

/** Field-level validation errors returned by the backend (422/409). */
export function getFieldErrors(error: unknown): Record<string, string> {
  if (axios.isAxiosError<ApiResponse<unknown>>(error)) return error.response?.data?.errors ?? {}
  return {}
}

export async function unwrap<T>(promise: Promise<{ data: ApiResponse<T> }>): Promise<T> {
  const res = await promise
  return res.data.data
}
