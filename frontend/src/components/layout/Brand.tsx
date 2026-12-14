import { useSettings } from '@/context/SettingsContext'
import { cn } from '@/lib/utils'

/** Project logo (or fallback monogram). */
export function BrandLogo({ className }: { className?: string }) {
  const { settings, logoSrc } = useSettings()
  if (logoSrc) {
    return (
      <img
        src={logoSrc}
        alt={`لوگوی ${settings.projectName}`}
        className={cn('size-10 shrink-0 rounded-xl bg-white object-contain p-1 shadow-sm ring-1 ring-line', className)}
      />
    )
  }
  return (
    <span
      aria-hidden
      className={cn(
        'bg-brand-gradient flex size-10 shrink-0 items-center justify-center rounded-xl text-lg font-extrabold text-white shadow-[0_8px_20px_-8px_rgb(99_102_241/0.9)]',
        className,
      )}
    >
      {settings.projectName.trim().slice(0, 1) || 'P'}
    </span>
  )
}
