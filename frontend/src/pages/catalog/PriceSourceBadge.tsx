import { Badge } from '@/components/ui/Feedback'
import type { PriceSource } from '@/types'

/** Where a product's current price comes from: its own price, its group's price, or none yet. */
export function PriceSourceBadge({ source }: { source: PriceSource | null }) {
  if (source === 'PRODUCT') return <Badge tone="info">قیمت اختصاصی</Badge>
  if (source === 'GROUP') return <Badge tone="primary">قیمت گروه</Badge>
  return <Badge tone="warning">بدون قیمت</Badge>
}
