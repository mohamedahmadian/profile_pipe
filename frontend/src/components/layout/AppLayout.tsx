import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { Header } from './Header'
import { BuyerBottomNav } from './BuyerBottomNav'
import { Sidebar } from './Sidebar'
import { Breadcrumb, type Crumb } from '@/components/ui/Breadcrumb'
import { useAuth } from '@/context/AuthContext'
import { useIsBuyer } from '@/hooks/useIsBuyer'
import { usePortalCart } from '@/hooks/usePortalCart'
import { findMenuForPath } from '@/lib/menu'
import { withPortalCartMenu } from '@/lib/portalCart'
import { cn } from '@/lib/utils'

const STATIC_CRUMBS: Record<string, Crumb[]> = {
  '/profile': [{ label: 'حساب کاربری' }, { label: 'ویرایش پروفایل' }],
  '/profile/password': [{ label: 'حساب کاربری' }, { label: 'تغییر رمز عبور' }],
}

const DOUBLE_PRESS_MS = 500

const isEditable = (el: Element | null) =>
  Boolean(el && (el.matches('input, textarea, select') || (el as HTMLElement).isContentEditable))

export function AppLayout() {
  const [menuOpen, setMenuOpen] = useState(false)
  const location = useLocation()
  const navigate = useNavigate()
  const { user } = useAuth()
  const isBuyer = useIsBuyer()
  const { hasItems } = usePortalCart()
  const closeMenu = useCallback(() => setMenuOpen(false), [])
  const menus = useMemo(() => withPortalCartMenu(user?.menus ?? [], isBuyer && hasItems), [user?.menus, isBuyer, hasItems])

  const menu = useMemo(
    () => findMenuForPath(menus, location.pathname),
    [location.pathname, menus],
  )

  const crumbs = useMemo<Crumb[]>(() => {
    const fixed = STATIC_CRUMBS[location.pathname]
    if (fixed) return fixed
    if (!menu) return []
    const isDetail = location.pathname !== menu.path
    return isDetail
      ? [{ label: menu.section }, { label: menu.title, to: menu.path }, { label: location.pathname.endsWith('/new') ? 'جدید' : 'جزئیات' }]
      : [{ label: menu.section }, { label: menu.title }]
  }, [location.pathname, menu])

  // Esc works like the browser's Back button.
  const escState = useRef({ menuOpen, parent: null as string | null })
  escState.current = {
    menuOpen,
    parent: location.pathname.startsWith('/profile/') ? '/profile' : menu && location.pathname !== menu.path ? menu.path : null,
  }

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return
      const state = escState.current

      // Let open overlays (drawer, dialogs, menus) handle Escape themselves.
      if (state.menuOpen || document.querySelector('[role="dialog"], [role="menu"]')) return

      // First Escape leaves a focused form field; the next one goes back.
      const active = document.activeElement
      if (isEditable(active)) {
        ;(active as HTMLElement).blur()
        return
      }

      event.preventDefault()
      // react-router keeps the position in the in-app history stack in history.state.idx
      const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0
      if (idx > 0) navigate(-1)
      else if (state.parent) navigate(state.parent)
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [navigate])

  // Pressing "+" twice quickly moves focus to the menu search box.
  useEffect(() => {
    let lastPlus = 0
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== '+' || event.repeat || event.ctrlKey || event.metaKey || event.altKey) return
      if (isEditable(document.activeElement) || document.querySelector('[role="dialog"], [role="menu"]')) return

      const now = Date.now()
      const isDouble = now - lastPlus < DOUBLE_PRESS_MS
      lastPlus = isDouble ? 0 : now
      if (!isDouble) return

      event.preventDefault()
      const isDesktop = window.matchMedia('(min-width: 1024px)').matches
      if (!isDesktop) setMenuOpen(true)
      // On mobile the drawer is inert until it has opened, so wait for the re-render.
      window.setTimeout(
        () => {
          const input = document.getElementById('menu-search') as HTMLInputElement | null
          input?.focus()
          input?.select()
        },
        isDesktop ? 0 : 60,
      )
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [])

  return (
    <div className="flex min-h-dvh">
      <a
        href="#main-content"
        className="fixed start-3 top-3 z-[100] -translate-y-20 rounded-xl bg-primary px-4 py-2 text-sm font-medium text-primary-fg shadow-pop transition focus:translate-y-0"
      >
        رفتن به محتوای اصلی
      </a>
      <Sidebar open={menuOpen} onClose={closeMenu} />
      <div className="flex min-w-0 flex-1 flex-col">
        <Header onMenuClick={() => setMenuOpen(true)} menuOpen={menuOpen} />
        <main id="main-content" tabIndex={-1} className="flex-1 outline-none">
          <div className={cn('mx-auto w-full max-w-[1500px] px-4 py-5 sm:px-6 sm:py-6 lg:px-8', isBuyer && 'pb-24 lg:pb-6')}>
            {crumbs.length > 0 && <Breadcrumb items={crumbs} />}
            <motion.div
              key={location.pathname}
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.28, ease: 'easeOut' }}
            >
              <Outlet />
            </motion.div>
          </div>
        </main>
        <footer className={cn('px-4 pb-5 text-center text-xs text-muted sm:px-6 lg:px-8', isBuyer && 'hidden lg:block')}>
          © {new Date().toLocaleDateString('fa-IR', { year: 'numeric' })} — تمامی حقوق محفوظ است
        </footer>
      </div>
      {isBuyer && <BuyerBottomNav />}
    </div>
  )
}
