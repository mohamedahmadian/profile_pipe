import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Calendar, Check, ChevronDown, KeyRound, LogOut, Menu, Moon, Settings, SlidersHorizontal, Sun, UserCog } from 'lucide-react'
import { toast } from 'sonner'
import { Dropdown, MenuItem } from '@/components/ui/Dropdown'
import { Avatar } from '@/components/ui/Card'
import { useAuth } from '@/context/AuthContext'
import { useTheme } from '@/context/ThemeContext'
import { formatGregorianLong, formatJalaliLong } from '@/lib/date'
import { assetUrl, cn } from '@/lib/utils'

function useNow(intervalMs = 60_000) {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), intervalMs)
    return () => window.clearInterval(id)
  }, [intervalMs])
  return now
}

export function Header({ onMenuClick, menuOpen }: { onMenuClick: () => void; menuOpen: boolean }) {
  const { user, logout, can } = useAuth()
  const { theme, setTheme } = useTheme()
  const navigate = useNavigate()
  const now = useNow()

  if (!user) return null

  const handleLogout = async () => {
    await logout()
    toast.success('با موفقیت از حساب کاربری خارج شدید')
    navigate('/login', { replace: true })
  }

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-surface/80 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-[1500px] items-center gap-3 px-4 sm:px-6 lg:px-8">
        {/* Right side (start in RTL): hamburger + greeting */}
        <button
          type="button"
          onClick={onMenuClick}
          aria-label="باز کردن منو"
          aria-expanded={menuOpen}
          aria-controls="app-sidebar"
          className="-ms-1 flex size-10 items-center justify-center rounded-xl border border-line bg-surface text-fg transition hover:border-primary hover:text-primary active:scale-95 lg:hidden"
        >
          <Menu className="size-5" />
        </button>

        <div className="hidden min-w-0 sm:block">
          <p className="truncate text-sm font-bold text-fg">
            سلام، <span className="text-brand-gradient">{user.fullName}</span> 👋
          </p>
          <p className="text-xs text-muted">امیدواریم روز پرانرژی و موفقی داشته باشید</p>
        </div>

        {/* Left side (end in RTL): dates + settings */}
        <div className="ms-auto flex items-center gap-2 sm:gap-3">
          <div className="hidden items-center gap-2.5 rounded-xl border border-line bg-surface-2 px-3 py-1.5 md:flex" aria-label="تاریخ امروز">
            <Calendar className="size-4 text-primary" aria-hidden />
            <div className="text-right leading-tight">
              <p className="text-[12.5px] font-bold text-fg">{formatJalaliLong(now)}</p>
              <p dir="ltr" className="text-right text-[11px] text-muted">
                {formatGregorianLong(now)}
              </p>
            </div>
          </div>

          <Dropdown
            anchor="left"
            label="تنظیمات و حساب کاربری"
            panelClassName="w-72"
            trigger={({ open, triggerProps }) => (
              <button
                type="button"
                {...triggerProps}
                aria-label="تنظیمات و حساب کاربری"
                className={cn(
                  'flex h-10 items-center gap-2 rounded-xl border bg-surface ps-1.5 pe-2.5 transition hover:border-primary active:scale-95',
                  open ? 'border-primary text-primary' : 'border-line text-fg',
                )}
              >
                <Avatar name={user.fullName} src={assetUrl(user.avatarUrl)} size={30} />
                <Settings className={cn('size-[18px] transition-transform duration-300', open && 'rotate-90')} aria-hidden />
                <ChevronDown className={cn('hidden size-4 text-muted transition-transform sm:block', open && 'rotate-180')} aria-hidden />
              </button>
            )}
          >
            {({ close }) => (
              <>
                <div className="mb-1.5 flex items-center gap-3 rounded-xl bg-primary-soft/60 p-3">
                  <Avatar name={user.fullName} src={assetUrl(user.avatarUrl)} size={42} />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-fg">{user.fullName}</p>
                    <p dir="ltr" className="truncate text-start text-[11px] text-muted">
                      {user.email}
                    </p>
                  </div>
                </div>

                <div className="mb-1.5 rounded-xl border border-line bg-surface-2 px-3 py-2 text-[12px] md:hidden">
                  <p className="text-right font-bold text-fg">{formatJalaliLong(now)}</p>
                  <p dir="ltr" className="text-right text-muted">
                    {formatGregorianLong(now)}
                  </p>
                </div>

                {can('settings.update') && (
                  <MenuItem
                    icon={<SlidersHorizontal className="size-4" />}
                    onClick={() => {
                      close()
                      navigate('/settings')
                    }}
                  >
                    تنظیمات سیستم
                  </MenuItem>
                )}
                <p className="px-3 pb-1 pt-2 text-[11px] font-bold text-muted">حساب کاربری</p>
                <MenuItem
                  icon={<UserCog className="size-4" />}
                  onClick={() => {
                    close()
                    navigate('/profile')
                  }}
                >
                  ویرایش پروفایل
                </MenuItem>
                <MenuItem
                  icon={<KeyRound className="size-4" />}
                  onClick={() => {
                    close()
                    navigate('/profile/password')
                  }}
                >
                  تغییر رمز عبور
                </MenuItem>

                <p className="px-3 pb-1 pt-2 text-[11px] font-bold text-muted">نمایش</p>
                <div className="grid grid-cols-2 gap-1.5 px-1 pb-1">
                  {(
                    [
                      { value: 'light', label: 'روشن', icon: Sun },
                      { value: 'dark', label: 'تیره', icon: Moon },
                    ] as const
                  ).map(({ value, label, icon: Icon }) => (
                    <button
                      key={value}
                      type="button"
                      role="menuitem"
                      onClick={() => setTheme(value)}
                      aria-pressed={theme === value}
                      className={cn(
                        'flex items-center justify-center gap-2 rounded-xl border px-3 py-2 text-[13px] font-medium transition',
                        theme === value
                          ? 'border-primary bg-primary-soft text-primary'
                          : 'border-line text-muted hover:border-primary/50 hover:text-fg',
                      )}
                    >
                      <Icon className="size-4" aria-hidden />
                      {label}
                      {theme === value && <Check className="size-3.5" aria-hidden />}
                    </button>
                  ))}
                </div>

                <div className="my-1.5 h-px bg-line" />
                <MenuItem
                  danger
                  icon={<LogOut className="size-4" />}
                  onClick={() => {
                    close()
                    void handleLogout()
                  }}
                >
                  خروج از حساب
                </MenuItem>
              </>
            )}
          </Dropdown>
        </div>
      </div>
    </header>
  )
}
