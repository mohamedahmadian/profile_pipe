import { createContext, useContext, useEffect, useMemo, type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { settingsApi } from '@/api/services'
import { assetUrl } from '@/lib/utils'
import type { AppSettings } from '@/types'

const FALLBACK: AppSettings = {
  projectName: 'پنل مدیریت',
  pageTitle: 'پنل مدیریت',
  logoFileId: null,
  logoUrl: null,
}

interface SettingsContextValue {
  settings: AppSettings
  logoSrc: string | null
  loading: boolean
}

const SettingsContext = createContext<SettingsContextValue | null>(null)

export function SettingsProvider({ children }: { children: ReactNode }) {
  const { data, isLoading } = useQuery({
    queryKey: ['settings', 'public'],
    queryFn: settingsApi.getPublic,
    staleTime: 5 * 60 * 1000,
    retry: 1,
  })

  const settings = data ?? FALLBACK
  const logoSrc = assetUrl(settings.logoUrl)

  useEffect(() => {
    document.title = settings.pageTitle || settings.projectName
    const favicon = document.getElementById('favicon') as HTMLLinkElement | null
    if (favicon && logoSrc) favicon.href = logoSrc
  }, [settings.pageTitle, settings.projectName, logoSrc])

  const value = useMemo(() => ({ settings, logoSrc, loading: isLoading }), [settings, logoSrc, isLoading])
  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>
}

export function useSettings() {
  const ctx = useContext(SettingsContext)
  if (!ctx) throw new Error('useSettings must be used within SettingsProvider')
  return ctx
}
