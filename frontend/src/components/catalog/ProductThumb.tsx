import { Layers, Package } from 'lucide-react'
import { assetUrl, cn } from '@/lib/utils'

/**
 * Picture of a product: its own logo, otherwise the picture of its group, otherwise a default icon.
 * Pass only `imageUrl` (and `kind="group"`) to show a group.
 */
export function ProductThumb({
  logoUrl,
  groupImageUrl,
  kind = 'product',
  alt = '',
  className = 'size-10',
}: {
  logoUrl?: string | null
  groupImageUrl?: string | null
  kind?: 'product' | 'group'
  alt?: string
  className?: string
}) {
  const src = assetUrl(logoUrl || groupImageUrl)
  const Icon = kind === 'group' ? Layers : Package
  return (
    <span className={cn('flex shrink-0 items-center justify-center overflow-hidden rounded-lg border border-line bg-surface-2', className)}>
      {src ? <img src={src} alt={alt} loading="lazy" className="size-full object-contain" /> : <Icon className="size-1/2 text-muted" aria-hidden />}
    </span>
  )
}
