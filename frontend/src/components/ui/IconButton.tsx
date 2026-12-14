import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { cn } from '@/lib/utils'

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  label: string
  tone?: 'default' | 'danger' | 'success'
  children: ReactNode
}

const tones = {
  default: 'text-muted hover:bg-primary-soft hover:text-primary',
  danger: 'text-muted hover:bg-danger-soft hover:text-danger-fg',
  success: 'text-muted hover:bg-success-soft hover:text-success-fg',
}

/** Square icon-only button. `label` is used for the tooltip and screen readers. */
export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { label, tone = 'default', className, children, type = 'button', ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      title={label}
      aria-label={label}
      className={cn(
        'inline-flex size-9 items-center justify-center rounded-xl transition duration-150 active:scale-90 disabled:pointer-events-none disabled:opacity-40',
        tones[tone],
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  )
})
