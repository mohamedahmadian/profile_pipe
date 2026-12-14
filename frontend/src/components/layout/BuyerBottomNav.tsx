import { NavLink } from 'react-router-dom'
import { useAuth } from '@/context/AuthContext'
import { getIcon } from '@/lib/icons'
import { cn } from '@/lib/utils'

/** Thumb-reachable tab bar for the buyer panel on phones and tablets. */
export function BuyerBottomNav() {
  const { user } = useAuth()
  const items = (user?.menus ?? []).filter((m) => m.path.startsWith('/portal'))
  if (items.length === 0) return null

  return (
    <nav
      aria-label="ناوبری اصلی"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_24px_-12px_rgb(15_23_42/0.18)] backdrop-blur-xl lg:hidden"
    >
      <ul className="mx-auto flex h-16 max-w-xl items-stretch justify-around px-1">
        {items.map((item) => {
          const Icon = getIcon(item.icon)
          return (
            <li key={item.path} className="flex-1">
              <NavLink
                to={item.path}
                className={({ isActive }) =>
                  cn(
                    'relative flex h-full flex-col items-center justify-center gap-1 rounded-xl text-[11px] font-medium transition active:scale-95',
                    isActive ? 'text-primary' : 'text-muted hover:text-fg',
                  )
                }
              >
                {({ isActive }) => (
                  <>
                    {isActive && <span className="absolute top-0 h-0.5 w-8 rounded-full bg-primary" aria-hidden />}
                    <Icon className="size-[22px]" strokeWidth={isActive ? 2.2 : 1.8} aria-hidden />
                    <span className="max-w-full truncate px-1">{item.title}</span>
                  </>
                )}
              </NavLink>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
