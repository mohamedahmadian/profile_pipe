import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { cn } from '@/lib/utils'

interface DropdownProps {
  /** Renders the trigger button. Spread `triggerProps` on it. */
  trigger: (api: { open: boolean; triggerProps: Record<string, unknown> }) => ReactNode
  children: (api: { close: () => void }) => ReactNode
  /** Physical side the panel is anchored to. */
  anchor?: 'left' | 'right'
  /** Opens the panel below (default) or above the trigger (e.g. for buttons at the bottom of a card). */
  placement?: 'bottom' | 'top'
  panelClassName?: string
  label?: string
}

const VIEWPORT_MARGIN = 8
const PANEL_GAP = 8

export function Dropdown({ trigger, children, anchor = 'left', placement = 'bottom', panelClassName, label }: DropdownProps) {
  const preferUp = placement === 'top'
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const menuId = useId()
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null)

  const close = useCallback(() => setOpen(false), [])

  const place = useCallback(() => {
    const triggerEl = rootRef.current
    const panel = panelRef.current
    if (!triggerEl || !panel) return
    const rect = triggerEl.getBoundingClientRect()
    const width = panel.offsetWidth
    const height = panel.offsetHeight
    let left = anchor === 'left' ? rect.left : rect.right - width
    left = Math.min(Math.max(VIEWPORT_MARGIN, left), Math.max(VIEWPORT_MARGIN, window.innerWidth - width - VIEWPORT_MARGIN))
    const spaceBelow = window.innerHeight - rect.bottom - PANEL_GAP
    const spaceAbove = rect.top - PANEL_GAP
    const openUp = preferUp ? spaceAbove >= height || spaceAbove >= spaceBelow : spaceBelow < height && spaceAbove > spaceBelow
    let top = openUp ? rect.top - height - PANEL_GAP : rect.bottom + PANEL_GAP
    top = Math.min(Math.max(VIEWPORT_MARGIN, top), Math.max(VIEWPORT_MARGIN, window.innerHeight - height - VIEWPORT_MARGIN))
    setPos({ top, left })
  }, [anchor, preferUp])

  useLayoutEffect(() => {
    if (!open) {
      setPos(null)
      return
    }
    place()
  }, [open, place])

  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: MouseEvent | TouchEvent) => {
      const target = event.target as Node
      if (rootRef.current?.contains(target) || panelRef.current?.contains(target)) return
      setOpen(false)
    }
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false)
        rootRef.current?.querySelector<HTMLElement>('[aria-haspopup]')?.focus()
      }
    }
    const onScroll = (event: Event) => {
      if (panelRef.current?.contains(event.target as Node)) return
      place()
    }
    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('touchstart', onPointerDown)
    document.addEventListener('keydown', onKey)
    window.addEventListener('resize', place)
    window.addEventListener('scroll', onScroll, true)
    // Move focus into the menu for keyboard users.
    const timer = window.setTimeout(() => panelRef.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus(), 30)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('touchstart', onPointerDown)
      document.removeEventListener('keydown', onKey)
      window.removeEventListener('resize', place)
      window.removeEventListener('scroll', onScroll, true)
      window.clearTimeout(timer)
    }
  }, [open, place])

  const onMenuKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const items = [...(panelRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]:not([disabled])') ?? [])]
    if (items.length === 0) return
    const index = items.indexOf(document.activeElement as HTMLElement)
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      items[(index + 1) % items.length].focus()
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      items[(index - 1 + items.length) % items.length].focus()
    } else if (event.key === 'Home') {
      event.preventDefault()
      items[0].focus()
    } else if (event.key === 'End') {
      event.preventDefault()
      items[items.length - 1].focus()
    } else if (event.key === 'Tab') {
      setOpen(false)
    }
  }

  return (
    <div ref={rootRef} className="relative">
      {trigger({
        open,
        triggerProps: {
          'aria-haspopup': 'menu',
          'aria-expanded': open,
          'aria-controls': open ? menuId : undefined,
          onClick: () => setOpen((v) => !v),
        },
      })}
      {createPortal(
        <AnimatePresence>
          {open && (
            <motion.div
              ref={panelRef}
              id={menuId}
              role="menu"
              aria-label={label}
              onKeyDown={onMenuKeyDown}
              style={pos ? { top: pos.top, left: pos.left } : { top: 0, left: 0 }}
              initial={{ opacity: 0, y: preferUp ? 8 : -8, scale: 0.96 }}
              animate={{ opacity: pos ? 1 : 0, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: preferUp ? 6 : -6, scale: 0.97 }}
              transition={{ duration: 0.16 }}
              className={cn(
                'fixed z-[90] min-w-52 overflow-hidden rounded-2xl border border-line bg-surface p-1.5 shadow-pop',
                panelClassName,
              )}
            >
              {children({ close })}
            </motion.div>
          )}
        </AnimatePresence>,
        document.body,
      )}
    </div>
  )
}

interface MenuItemProps {
  icon?: ReactNode
  children: ReactNode
  onClick?: () => void
  danger?: boolean
  disabled?: boolean
}

export function MenuItem({ icon, children, onClick, danger, disabled }: MenuItemProps) {
  return (
    <button
      type="button"
      role="menuitem"
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-start text-[13px] font-medium transition disabled:opacity-50',
        danger ? 'text-danger-fg hover:bg-danger-soft' : 'text-fg hover:bg-primary-soft hover:text-primary',
      )}
    >
      {icon && <span className="shrink-0 opacity-80">{icon}</span>}
      {children}
    </button>
  )
}
