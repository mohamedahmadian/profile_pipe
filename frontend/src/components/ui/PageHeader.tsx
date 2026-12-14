import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { motion } from 'framer-motion'

interface PageHeaderProps {
  title: string
  description?: string
  icon: LucideIcon
  actions?: ReactNode
}

/** Consistent page header: gradient icon, title, description and action buttons. */
export function PageHeader({ title, description, icon: Icon, actions }: PageHeaderProps) {
  return (
    <motion.header
      initial={{ opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className="relative mb-6 flex flex-col gap-4 overflow-hidden rounded-2xl border border-line bg-surface p-4 shadow-card sm:flex-row sm:items-center sm:p-5"
    >
      <div className="pointer-events-none absolute -start-16 -top-20 size-56 rounded-full bg-primary/10 blur-3xl" aria-hidden />
      <div className="relative flex min-w-0 flex-1 items-center gap-4">
        <div className="bg-brand-gradient flex size-12 shrink-0 items-center justify-center rounded-2xl text-white shadow-[0_10px_24px_-10px_rgb(99_102_241/0.9)] sm:size-14">
          <Icon className="size-6 sm:size-7" strokeWidth={1.8} aria-hidden />
        </div>
        <div className="min-w-0">
          <h1 className="truncate text-lg font-extrabold text-fg sm:text-xl">{title}</h1>
          {description && <p className="mt-0.5 line-clamp-2 text-[13px] text-muted">{description}</p>}
        </div>
      </div>
      {actions && <div className="relative flex flex-wrap items-center gap-2">{actions}</div>}
    </motion.header>
  )
}
