import { useState, type MouseEvent, type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Boxes, Package, PackageSearch, Scale, Tag, Wallet } from 'lucide-react'
import { portalApi, productsApi } from '@/api/services'
import { Button } from '@/components/ui/Button'
import { EmptyState, Skeleton } from '@/components/ui/Feedback'
import { Modal } from '@/components/ui/Modal'
import { useAuth } from '@/context/AuthContext'
import { queryKeys } from '@/hooks/queries'
import { formatKg, formatNumber, formatRial } from '@/lib/format'
import { assetUrl, cn } from '@/lib/utils'
import { InfoRow } from './common'

/** Product data shown in the details modal (same shape for staff and buyers). */
interface ProductView {
  id: string
  name: string
  code: string | null
  groupName: string
  dimensions: string | null
  thicknessMm: number | null
  lengthM: number | null
  pieceWeightKg: number | null
  piecesPerBundle: number | null
  bundleWeightKg: number | null
  pricePerKg: number | null
  images: string[]
}

type Mode = 'staff' | 'buyer'

/** Own pictures first; the group picture only when the product has none. */
function gallery(logo: string | null, extra: string[], groupImage: string | null): string[] {
  const own = [logo, ...extra].filter((u): u is string => Boolean(u))
  return own.length > 0 ? own : groupImage ? [groupImage] : []
}

function useProductViews(mode: Mode, enabled: boolean) {
  return useQuery({
    queryKey: [...queryKeys.products, 'detail-view', mode],
    enabled,
    staleTime: 60_000,
    queryFn: async (): Promise<ProductView[]> => {
      if (mode === 'buyer') {
        const products = await portalApi.products()
        return products.map((p) => ({
          id: p.id,
          name: p.name,
          code: null,
          groupName: p.groupName,
          dimensions: p.dimensions,
          thicknessMm: null,
          lengthM: null,
          pieceWeightKg: null,
          piecesPerBundle: p.piecesPerBundle,
          bundleWeightKg: p.bundleWeightKg,
          pricePerKg: p.pricePerKg,
          images: gallery(p.logoUrl, p.imageUrls, p.groupImageUrl),
        }))
      }
      const products = await productsApi.list()
      return products.map((p) => ({
        id: p.id,
        name: p.name,
        code: p.code,
        groupName: p.groupName,
        dimensions: p.dimensions,
        thicknessMm: p.thicknessMm,
        lengthM: p.lengthM,
        pieceWeightKg: p.pieceWeightKg,
        piecesPerBundle: p.piecesPerBundle,
        bundleWeightKg: p.bundleWeightKg,
        pricePerKg: p.pricePerKg,
        images: gallery(p.logoUrl, p.images.map((i) => i.url), p.groupImageUrl),
      }))
    },
  })
}

/**
 * A product name that opens the product details in a modal (pointer cursor, underline on hover).
 * Staff without the product list permission just see the plain name.
 */
export function ProductLink({
  productId,
  name,
  mode,
  className,
  children,
}: {
  productId: string
  name: string
  mode: Mode
  className?: string
  children?: ReactNode
}) {
  const { can } = useAuth()
  const [open, setOpen] = useState(false)
  const allowed = mode === 'buyer' || can('products.list')
  if (!allowed) return <span className={className}>{children ?? name}</span>

  const openModal = (event: MouseEvent) => {
    // The name may sit inside a clickable card (product picker): don't trigger the card.
    event.stopPropagation()
    setOpen(true)
  }

  return (
    <>
      <button
        type="button"
        onClick={openModal}
        title="مشاهده جزئیات کالا"
        className={cn(
          'cursor-pointer text-start transition hover:text-primary hover:underline hover:decoration-primary/50 hover:underline-offset-4 focus-visible:text-primary focus-visible:underline',
          className,
        )}
      >
        {children ?? name}
      </button>
      {/* React events bubble through portals: keep clicks inside the modal away from a clickable parent card. */}
      <span onClick={(event) => event.stopPropagation()}>
        <ProductDetailModal open={open} onClose={() => setOpen(false)} productId={productId} name={name} mode={mode} />
      </span>
    </>
  )
}

export function ProductDetailModal({
  open,
  onClose,
  productId,
  name,
  mode,
}: {
  open: boolean
  onClose: () => void
  productId: string
  name: string
  mode: Mode
}) {
  const query = useProductViews(mode, open)
  const product = query.data?.find((p) => p.id === productId)

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={product?.name ?? name}
      description={product?.groupName}
      size="lg"
      icon={
        <span className="flex size-10 items-center justify-center rounded-2xl bg-primary-soft text-primary">
          <Package className="size-5" aria-hidden />
        </span>
      }
      footer={
        <Button variant="secondary" onClick={onClose}>
          بستن
        </Button>
      }
    >
      {query.isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-44 rounded-2xl" />
          <Skeleton className="h-24 rounded-2xl" />
        </div>
      ) : !product ? (
        <EmptyState icon={PackageSearch} title="اطلاعات کالا در دسترس نیست" description="ممکن است این کالا غیرفعال یا حذف شده باشد." />
      ) : (
        <ProductBody product={product} />
      )}
    </Modal>
  )
}

function ProductBody({ product }: { product: ProductView }) {
  const [index, setIndex] = useState(0)
  const main = assetUrl(product.images[index] ?? product.images[0])
  const perBundle = product.bundleWeightKg && product.pricePerKg ? Math.round(product.bundleWeightKg * product.pricePerKg) : null

  const highlights = [
    { icon: Tag, label: 'قیمت هر کیلوگرم', value: product.pricePerKg !== null ? formatRial(product.pricePerKg) : 'ثبت نشده', accent: true },
    { icon: Wallet, label: 'قیمت تقریبی هر بسته', value: perBundle !== null ? formatRial(perBundle) : 'ثبت نشده', accent: true },
    { icon: Scale, label: 'وزن هر بسته', value: product.bundleWeightKg !== null ? `≈ ${formatKg(product.bundleWeightKg)}` : '—', accent: false },
    { icon: Boxes, label: 'تعداد در بسته', value: product.piecesPerBundle !== null ? `${formatNumber(product.piecesPerBundle)} عدد` : '—', accent: false },
  ]

  return (
    <div className="space-y-4">
      <div className="flex flex-col items-center gap-3">
        <div className="flex h-44 w-full max-w-xs items-center justify-center overflow-hidden rounded-2xl border border-line bg-surface-2 sm:h-48">
          {main ? <img src={main} alt={product.name} className="size-full object-contain p-3" /> : <Package className="size-12 text-muted/50" aria-hidden />}
        </div>
        {product.images.length > 1 && (
          <ul className="flex max-w-full gap-2 overflow-x-auto p-1" aria-label="تصاویر کالا">
            {product.images.map((url, i) => (
              <li key={`${url}-${i}`}>
                <button
                  type="button"
                  onClick={() => setIndex(i)}
                  aria-label={`تصویر ${formatNumber(i + 1)}`}
                  className={cn(
                    'size-12 overflow-hidden rounded-lg border-2 bg-surface-2 transition',
                    i === index ? 'border-primary' : 'border-line hover:border-primary/50',
                  )}
                >
                  <img src={assetUrl(url) ?? ''} alt="" className="size-full object-cover" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <ul className="grid grid-cols-2 gap-2">
        {highlights.map(({ icon: Icon, label, value, accent }) => (
          <li key={label} className={cn('rounded-xl border px-3 py-2.5', accent ? 'border-primary/20 bg-primary-soft/60' : 'border-line bg-surface-2')}>
            <p className="flex items-center gap-1.5 text-[11px] text-muted">
              <Icon className="size-3.5 shrink-0 text-primary" aria-hidden />
              {label}
            </p>
            <p className="mt-1 text-sm font-extrabold text-fg">{value}</p>
          </li>
        ))}
      </ul>

      <dl className="divide-y divide-line rounded-xl border border-line px-4">
        <InfoRow label="گروه کالا">{product.groupName}</InfoRow>
        {product.code && (
          <InfoRow label="کد کالا">
            <span dir="ltr">{product.code}</span>
          </InfoRow>
        )}
        {product.dimensions && <InfoRow label="ابعاد">{product.dimensions}</InfoRow>}
        {product.thicknessMm !== null && <InfoRow label="ضخامت">{`${formatNumber(product.thicknessMm)} میلی‌متر`}</InfoRow>}
        {product.lengthM !== null && <InfoRow label="طول">{`${formatNumber(product.lengthM)} متر`}</InfoRow>}
        {product.pieceWeightKg !== null && <InfoRow label="وزن هر شاخه / عدد">{formatKg(product.pieceWeightKg)}</InfoRow>}
      </dl>
    </div>
  )
}
