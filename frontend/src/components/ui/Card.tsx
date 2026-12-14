import type { HTMLAttributes, ReactNode } from 'react'
import { cn, avatarGradient, initials } from '@/lib/utils'

export function Card({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('rounded-2xl border border-line bg-surface shadow-card', className)} {...rest} />
}

export function CardHeader({ title, description, action, icon }: { title: string; description?: string; action?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-3 border-b border-line px-5 py-4">
      {icon && <div className="flex size-9 items-center justify-center rounded-xl bg-primary-soft text-primary">{icon}</div>}
      <div className="min-w-0 flex-1">
        <h2 className="text-[15px] font-bold text-fg">{title}</h2>
        {description && <p className="text-xs text-muted">{description}</p>}
      </div>
      {action}
    </div>
  )
}

export function Avatar({ name, src, size = 40, className }: { name: string; src?: string | null; size?: number; className?: string }) {
  const style = { width: size, height: size, fontSize: Math.max(11, size * 0.36) }
  if (src) {
    return <img src={src} alt={name} style={style} className={cn('shrink-0 rounded-full object-cover ring-2 ring-surface', className)} />
  }
  return (
    <span
      style={style}
      aria-label={name}
      className={cn('flex shrink-0 items-center justify-center rounded-full bg-gradient-to-br font-bold text-white ring-2 ring-surface', avatarGradient(name), className)}
    >
      {initials(name)}
    </span>
  )
}
