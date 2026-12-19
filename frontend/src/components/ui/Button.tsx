import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { Loader2 } from 'lucide-react'
import { cn } from '@/lib/utils'

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'dangerSoft' | 'soft' | 'outline'
type Size = 'sm' | 'md' | 'lg' | 'icon'

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
  size?: Size
  loading?: boolean
  icon?: ReactNode
}

const variants: Record<Variant, string> = {
  primary:
    'bg-brand-gradient text-white shadow-[0_6px_18px_-6px_rgb(99_102_241/0.7)] hover:brightness-110 hover:shadow-[0_8px_22px_-6px_rgb(99_102_241/0.8)] active:brightness-95',
  secondary: 'border border-primary/40 bg-primary-soft text-primary font-semibold hover:border-primary hover:bg-primary/15',
  ghost: 'text-muted hover:bg-primary-soft hover:text-primary',
  soft: 'bg-primary-soft text-primary hover:brightness-95',
  /** Tinted, bordered primary button: clearly a button, but quieter than `primary`. */
  outline: 'border border-primary/40 bg-primary-soft text-primary font-semibold hover:border-primary hover:bg-primary/15',
  /** Light red cancel / abort button. */
  dangerSoft: 'border border-danger/30 bg-danger-soft text-danger-fg hover:border-danger/60 hover:bg-danger/15',
  danger:
    'bg-danger text-white shadow-[0_6px_18px_-8px_rgb(244_63_94/0.8)] hover:brightness-110 active:brightness-95',
}

const sizes: Record<Size, string> = {
  sm: 'h-8 px-3 text-xs gap-1.5 rounded-lg',
  md: 'h-10 px-4 text-sm gap-2 rounded-xl',
  lg: 'h-12 px-6 text-base gap-2 rounded-xl',
  icon: 'h-9 w-9 rounded-xl justify-center',
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'primary', size = 'md', loading, icon, className, children, disabled, type = 'button', ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn(
        'inline-flex select-none items-center justify-center whitespace-nowrap font-medium transition duration-200',
        'active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-55 disabled:active:scale-100',
        variants[variant],
        sizes[size],
        className,
      )}
      {...rest}
    >
      {loading ? <Loader2 className="size-4 animate-spin" aria-hidden /> : icon}
      {children}
    </button>
  )
})
