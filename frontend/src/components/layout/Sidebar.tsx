import { useEffect, useMemo, useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { ChevronDown, Search, SearchX, X } from 'lucide-react'
import { BrandLogo } from './Brand'
import { Avatar } from '@/components/ui/Card'
import { Badge } from '@/components/ui/Feedback'
import { useAuth } from '@/context/AuthContext'
import { useSettings } from '@/context/SettingsContext'
import { useIsBuyer } from '@/hooks/useIsBuyer'
import { useMediaQuery } from '@/hooks/useMediaQuery'
import { usePortalCart } from '@/hooks/usePortalCart'
import { getIcon } from '@/lib/icons'
import { isMenuActive } from '@/lib/menu'
import { withPortalCartMenu } from '@/lib/portalCart'
import { formatNumber } from '@/lib/format'
import { assetUrl, cn } from '@/lib/utils'
import type { MenuItem } from '@/types'

interface SidebarProps {
  open: boolean
  onClose: () => void
}

interface Section {
  title: string
  order: number
  items: MenuItem[]
}

const COLLAPSED_KEY = 'sidebar:collapsed'

function loadCollapsed(): string[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(COLLAPSED_KEY) ?? '[]')
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

export function Sidebar({ open, onClose }: SidebarProps) {
  const { user } = useAuth()
  const { settings } = useSettings()
  const location = useLocation()
  const [query, setQuery] = useState('')
  const [collapsed, setCollapsed] = useState<string[]>(loadCollapsed)
  const isDesktop = useMediaQuery('(min-width: 1024px)')
  const isBuyer = useIsBuyer()
  const { hasItems, itemCount } = usePortalCart()
  const menus = useMemo(() => withPortalCartMenu(user?.menus ?? [], isBuyer && hasItems), [user?.menus, isBuyer, hasItems])

  const searching = query.trim().length > 0

  const sections = useMemo<Section[]>(() => {
    const term = query.trim().toLowerCase()
    const map = new Map<string, Section>()
    for (const item of menus) {
      if (term && !item.title.toLowerCase().includes(term) && !item.section.toLowerCase().includes(term)) continue
      const sectionTitle = item.section
      const section = map.get(sectionTitle) ?? { title: sectionTitle, order: item.order, items: [] }
      section.order = Math.min(section.order, item.order)
      section.items.push(item)
      map.set(sectionTitle, section)
    }
    return [...map.values()].sort((a, b) => a.order - b.order)
  }, [menus, query])

  const toggleSection = (title: string) => {
    setCollapsed((prev) => {
      const next = prev.includes(title) ? prev.filter((t) => t !== title) : [...prev, title]
      try {
        localStorage.setItem(COLLAPSED_KEY, JSON.stringify(next))
      } catch {
        /* ignore */
      }
      return next
    })
  }

  // Close the drawer on navigation (mobile).
  useEffect(() => {
    onClose()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, onClose])

  return (
    <>
      <AnimatePresence>
        {open && (
          <motion.div
            key="backdrop"
            className="fixed inset-0 z-40 bg-slate-950/50 backdrop-blur-[2px] lg:hidden"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            aria-hidden
          />
        )}
      </AnimatePresence>

      <aside
        id="app-sidebar"
        aria-label="منوی اصلی"
        inert={!isDesktop && !open}
        className={cn(
          'fixed inset-y-0 right-0 z-50 flex w-[18.5rem] max-w-[86vw] flex-col border-e border-line bg-surface shadow-pop transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]',
          'lg:sticky lg:top-0 lg:z-20 lg:h-dvh lg:w-72 lg:max-w-none lg:translate-x-0 lg:shadow-none',
          open ? 'translate-x-0' : 'translate-x-full',
        )}
      >
        {/* Brand */}
        <div className="flex items-center gap-3 px-5 pb-3 pt-5">
          {isBuyer && user ? (
            <Avatar name={user.fullName} src={assetUrl(user.avatarUrl)} size={40} className="rounded-xl" />
          ) : (
            <BrandLogo />
          )}
          <div className="min-w-0 flex-1">
            <p className="truncate text-[15px] font-extrabold text-fg">{isBuyer ? 'پنل کاربری' : settings.projectName}</p>
            <p className="truncate text-[11px] text-muted">{isBuyer ? (user?.fullName ?? '') : 'پنل مدیریت'}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن منو"
            className="-me-2 rounded-lg p-2 text-muted transition hover:bg-primary-soft hover:text-primary lg:hidden"
          >
            <X className="size-5" />
          </button>
        </div>

        {/* Search */}
        {!isBuyer && (
        <div className="px-4 pb-2 pt-1">
          <div className="relative">
            <Search className="pointer-events-none absolute inset-y-0 start-3 my-auto size-4 text-muted" aria-hidden />
            <input
              id="menu-search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="جستجوی منو...  (دو بار +)"
              aria-label="جستجوی منوها (میانبر: دو بار فشردن +)"
              aria-keyshortcuts="+ +"
              className="h-10 w-full rounded-xl border border-line bg-surface-2 ps-9 pe-8 text-[13px] text-fg placeholder:text-muted/70 transition focus:border-primary focus:bg-surface focus:outline-none focus:ring-4 focus:ring-primary/15 [&::-webkit-search-cancel-button]:hidden"
            />
            {searching && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="پاک کردن جستجو"
                className="absolute inset-y-0 end-2 my-auto flex size-6 items-center justify-center rounded-md text-muted hover:text-primary"
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>
        </div>
        )}

        {/* Navigation */}
        <nav className="min-h-0 flex-1 overflow-y-auto px-3 py-2" aria-label="ناوبری">
          {sections.length === 0 ? (
            <div className="flex flex-col items-center gap-2 px-4 py-10 text-center text-muted">
              <SearchX className="size-8 opacity-60" aria-hidden />
              <p className="text-[13px]">{searching ? 'منویی با این نام پیدا نشد' : 'منویی برای شما تعریف نشده است'}</p>
            </div>
          ) : (
            sections.map((section) => {
              const flat = section.title === ''
              const isOpen = flat || searching || !collapsed.includes(section.title)
              const panelId = `section-${section.title}`
              return (
                <div key={section.title} className="mb-1.5">
                  {!flat && (
                    <button
                      type="button"
                      onClick={() => !searching && toggleSection(section.title)}
                      aria-expanded={isOpen}
                      aria-controls={panelId}
                      className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-sm font-bold text-fg transition hover:text-primary"
                    >
                      <span>{section.title}</span>
                      {!searching && (
                        <ChevronDown className={cn('size-4 transition-transform duration-200', !isOpen && '-rotate-90')} aria-hidden />
                      )}
                    </button>
                  )}
                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.ul
                        id={panelId}
                        key="content"
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.22, ease: 'easeInOut' }}
                        className="space-y-0.5 overflow-hidden"
                      >
                        {section.items.map((item) => {
                          const Icon = getIcon(item.icon)
                          const isActive = isMenuActive(item.path, location.pathname, menus)
                          return (
                            <li key={item.id}>
                              <Link
                                to={item.path}
                                aria-current={isActive ? 'page' : undefined}
                                className={cn(
                                  'group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13.5px] font-medium transition-all duration-200',
                                  isActive
                                    ? 'bg-primary-soft text-primary'
                                    : 'text-fg/80 hover:bg-surface-2 hover:text-primary',
                                )}
                              >
                                {isActive && (
                                  <motion.span
                                    layoutId="sidebar-active"
                                    className="bg-brand-gradient absolute inset-y-2 -start-3 w-1 rounded-e-full"
                                    transition={{ type: 'spring', stiffness: 400, damping: 32 }}
                                    aria-hidden
                                  />
                                )}
                                <span
                                  className={cn(
                                    'flex size-8 shrink-0 items-center justify-center rounded-lg transition-all duration-200',
                                    isActive
                                      ? 'bg-brand-gradient text-white shadow-[0_6px_14px_-6px_rgb(99_102_241/0.9)]'
                                      : 'bg-surface-2 text-muted group-hover:bg-primary-soft group-hover:text-primary',
                                  )}
                                >
                                  <Icon className="size-[18px]" strokeWidth={1.9} aria-hidden />
                                </span>
                                <span className="truncate">{item.title}</span>
                                {item.key === 'portal-cart' && (
                                  <Badge className="ms-auto" tone="primary">
                                    {formatNumber(itemCount)}
                                  </Badge>
                                )}
                              </Link>
                            </li>
                          )
                        })}
                      </motion.ul>
                    )}
                  </AnimatePresence>
                </div>
              )
            })
          )}
        </nav>

        {/* User card */}
        {user && (
          <div className="border-t border-line p-3">
            <NavLink
              to="/profile"
              className="flex items-center gap-3 rounded-xl p-2 transition hover:bg-surface-2"
            >
              <Avatar name={user.fullName} src={assetUrl(user.avatarUrl)} size={38} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-bold text-fg">{user.fullName}</p>
                <p className="truncate text-[11px] text-muted">{user.roles.map((r) => r.title).join('، ') || 'بدون نقش'}</p>
              </div>
            </NavLink>
          </div>
        )}
      </aside>
    </>
  )
}
