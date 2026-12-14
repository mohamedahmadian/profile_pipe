import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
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

export function Dropdown({ trigger, children, anchor = 'left', placement = 'bottom', panelClassName, label }: DropdownProps) {
  const up = placement === 'top'
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const menuId = useId()

  const close = useCallback(() => setOpen(false), [])

  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: MouseEvent | TouchEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false)
    }
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false)
        rootRef.current?.querySelector<HTMLElement>('[aria-haspopup]')?.focus()
      }
    }
    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('touchstart', onPointerDown)
    document.addEventListener('keydown', onKey)
    // Move focus into the menu for keyboard users.
    const timer = window.setTimeout(() => panelRef.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus(), 30)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('touchstart', onPointerDown)
      document.removeEventListener('keydown', onKey)
      window.clearTimeout(timer)
    }
  }, [open])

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
      <AnimatePresence>
        {open && (
          <motion.div
            ref={panelRef}
            id={menuId}
            role="menu"
            aria-label={label}
            onKeyDown={onMenuKeyDown}
            initial={{ opacity: 0, y: up ? 8 : -8, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: up ? 6 : -6, scale: 0.97 }}
            transition={{ duration: 0.16 }}
            className={cn(
              'absolute z-50 min-w-52 overflow-hidden rounded-2xl border border-line bg-surface p-1.5 shadow-pop',
              up ? 'bottom-full mb-2' : 'top-full mt-2',
              anchor === 'left'
                ? cn('left-0', up ? 'origin-bottom-left' : 'origin-top-left')
                : cn('right-0', up ? 'origin-bottom-right' : 'origin-top-right'),
              panelClassName,
            )}
          >
            {children({ close })}
          </motion.div>
        )}
      </AnimatePresence>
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
