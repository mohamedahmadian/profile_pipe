import { useEffect, useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import {
  Boxes,
  CalendarDays,
  Images,
  Info,
  Layers,
  LineChart,
  Package,
  PackageSearch,
  Ruler,
  Scale,
  Search,
  ShoppingCart,
  Store,
  Tag,
  Wallet,
  type LucideIcon,
} from 'lucide-react'
import { portalApi } from '@/api/services'
import { PriceHistoryModal } from '@/components/catalog/PriceHistoryModal'
import { ProductThumb } from '@/components/catalog/ProductThumb'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { ErrorState } from '@/components/ui/ErrorState'
import { Badge, EmptyState, Skeleton } from '@/components/ui/Feedback'
import { Input } from '@/components/ui/Field'
import { Modal } from '@/components/ui/Modal'
import { PageHeader } from '@/components/ui/PageHeader'
import { queryKeys } from '@/hooks/queries'
import { formatJalaliDate } from '@/lib/date'
import { formatKg, formatNumber, formatRial, toLatinDigits } from '@/lib/format'
import { kgToTonWords } from '@/lib/weightWords'
import { assetUrl, cn } from '@/lib/utils'
import type { PortalProduct } from '@/types'

const PAGE_SIZE = 12

function bundlePrice(p: PortalProduct): number | null {
  return p.pricePerKg && p.bundleWeightKg ? Math.round(p.pricePerKg * p.bundleWeightKg) : null
}

function DetailField({
  icon: Icon,
  label,
  children,
  accent,
  wide,
}: {
  icon: LucideIcon
  label: string
  children: ReactNode
  accent?: boolean
  wide?: boolean
}) {
  return (
    <div
      className={cn(
        'flex items-start gap-2.5 rounded-xl border px-3 py-2.5',
        accent ? 'border-primary/25 bg-primary-soft' : 'border-line bg-surface-2',
        wide && 'col-span-2',
      )}
    >
      <span
        className={cn(
          'mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg text-primary',
          accent ? 'bg-surface' : 'bg-primary-soft',
        )}
      >
        <Icon className="size-4" aria-hidden />
      </span>
      <div className="min-w-0">
        <dt className="text-[11px] text-muted">{label}</dt>
        <dd className={cn('mt-0.5 text-sm font-extrabold', accent ? 'text-primary' : 'text-fg')}>{children}</dd>
      </div>
    </div>
  )
}

export default function PortalProductsPage() {
  const navigate = useNavigate()
  const [detail, setDetail] = useState<PortalProduct | null>(null)
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [groupId, setGroupId] = useState('')
  const [page, setPage] = useState(1)
  const [chart, setChart] = useState<PortalProduct | null>(null)
  const [gallery, setGallery] = useState<PortalProduct | null>(null)
  const { data: groups } = useQuery({ queryKey: [...queryKeys.portal, 'product-groups'], queryFn: portalApi.productGroups })
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: [...queryKeys.portal, 'products', 'page', page, debouncedSearch, groupId],
    queryFn: () =>
      portalApi.productsPage({
        page,
        pageSize: PAGE_SIZE,
        search: debouncedSearch || undefined,
        groupId: groupId || undefined,
      }),
    placeholderData: keepPreviousData,
  })
  const products = data?.items ?? []

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const next = toLatinDigits(search).trim()
      if (next === debouncedSearch) return
      setDebouncedSearch(next)
      setPage(1)
    }, 300)
    return () => window.clearTimeout(timer)
  }, [search, debouncedSearch])

  useEffect(() => {
    if (data && page > data.totalPages) setPage(data.totalPages)
  }, [data, page])

  return (
    <>
      <PageHeader
        icon={Store}
        title="فروشگاه محصولات"
        description="قیمت هر کیلوگرم و وزن تقریبی هر بسته؛ برای مشاهده روند قیمت روی نمودار بزنید"
        actions={
          <Link to="/portal/orders/new" className="max-sm:w-full">
            <Button icon={<ShoppingCart className="size-4" />} className="max-sm:w-full">
              ثبت سفارش
            </Button>
          </Link>
        }
      />

      <div className="mb-4 space-y-3">
        <Input aria-label="جستجوی کالا" placeholder="جستجوی کالا..." startIcon={<Search className="size-4" />} value={search} onChange={(e) => setSearch(e.target.value)} />
        {(groups?.length ?? 0) > 1 && (
          <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0" role="tablist" aria-label="گروه کالا">
            {[{ id: '', name: 'همه' }, ...(groups ?? [])].map((g) => (
              <button
                key={g.id || 'all'}
                type="button"
                role="tab"
                aria-selected={groupId === g.id}
                onClick={() => {
                  setGroupId(g.id)
                  setPage(1)
                }}
                className={cn(
                  'shrink-0 rounded-full border px-3.5 py-1.5 text-[13px] font-medium transition',
                  groupId === g.id ? 'border-primary bg-primary text-primary-fg' : 'border-line bg-surface text-muted hover:border-primary/50 hover:text-fg',
                )}
              >
                {g.name}
              </button>
            ))}
          </div>
        )}
      </div>

      {isLoading ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-36 rounded-2xl" />
          ))}
        </div>
      ) : error ? (
        <ErrorState error={error} onRetry={() => void refetch()} />
      ) : products.length === 0 ? (
        <Card>
          <EmptyState icon={PackageSearch} title="کالایی پیدا نشد" description="عبارت جستجو یا گروه را تغییر دهید." />
        </Card>
      ) : (
        <>
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {products.map((p) => (
              <li
                key={p.id}
                role="button"
                tabIndex={0}
                aria-label={`جزئیات ${p.name}`}
                onClick={() => setDetail(p)}
                onKeyDown={(e) => {
                  if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
                    e.preventDefault()
                    setDetail(p)
                  }
                }}
                className="flex cursor-pointer flex-col rounded-2xl border border-line bg-surface p-4 shadow-card transition hover:border-primary hover:shadow-md focus-visible:border-primary focus-visible:outline-none"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-start gap-3">
                    <ProductThumb logoUrl={p.logoUrl} groupImageUrl={p.groupImageUrl} alt={p.name} className="size-14 rounded-xl" />
                    <div className="min-w-0">
                      <p className="text-sm font-bold leading-6 text-fg">{p.name}</p>
                      <p className="text-xs text-muted">{p.groupName}</p>
                      {p.imageUrls.length > 0 && (
                        <button type="button" onClick={(e) => { e.stopPropagation(); setGallery(p) }} className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
                          <Images className="size-3.5" aria-hidden />
                          {p.imageUrls.length.toLocaleString('fa-IR')} تصویر بیشتر
                        </button>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation()
                      setChart(p)
                    }}
                    aria-label={`نمودار قیمت ${p.name}`}
                    className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary transition hover:brightness-95 active:scale-95"
                  >
                    <LineChart className="size-5" />
                  </button>
                </div>
                <div className="mt-3 flex items-end justify-between gap-2">
                  <div>
                    <p className="text-[11px] text-muted">قیمت هر کیلوگرم</p>
                    <p className="text-xl font-extrabold text-fg">
                      {p.pricePerKg ? formatNumber(p.pricePerKg) : '—'} <span className="text-xs font-medium text-muted">ریال</span>
                    </p>
                  </div>
                  <div className="text-end">
                    <p className="text-[11px] text-muted">وزن تقریبی هر بسته</p>
                    <p className="text-sm font-bold text-fg">{formatKg(p.bundleWeightKg)}</p>
                    {kgToTonWords(p.bundleWeightKg) && (
                      <Badge tone="info" className="mt-1">
                        {kgToTonWords(p.bundleWeightKg)}
                      </Badge>
                    )}
                    <p className="mt-1 text-[11px] text-muted">
                      تعداد در هر بسته: <span className="font-bold text-fg">{p.piecesPerBundle ? formatNumber(p.piecesPerBundle) : '—'}</span>
                    </p>
                  </div>
                </div>
                <div className="mt-3 flex items-center justify-between gap-2 border-t border-line pt-3 text-xs text-muted">
                  <span>قیمت هر بسته</span>
                  <span className="text-sm font-bold text-fg">{bundlePrice(p) ? formatRial(bundlePrice(p) as number) : 'قیمت ثبت نشده'}</span>
                </div>
                <div className="mt-3 flex gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    className={p.orderable ? 'flex-1' : undefined}
                    icon={<Info className="size-4" />}
                    onClick={(e) => {
                      e.stopPropagation()
                      setDetail(p)
                    }}
                  >
                    جزئیات
                  </Button>
                  {p.orderable && (
                    <Button
                      size="sm"
                      className="flex-1"
                      icon={<ShoppingCart className="size-4" />}
                      onClick={(e) => {
                        e.stopPropagation()
                        navigate(`/portal/orders/new?product=${p.id}`)
                      }}
                    >
                      سفارش
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
          {data && data.total > 0 && (
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
              <p className="text-[13px] text-muted">
                نمایش {formatNumber((data.page - 1) * data.pageSize + 1)} تا {formatNumber(Math.min(data.page * data.pageSize, data.total))} از {formatNumber(data.total)} کالا
              </p>
              {data.totalPages > 1 && (
                <div className="flex items-center gap-3">
                  <Button variant="secondary" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                    قبلی
                  </Button>
                  <span className="text-[13px] text-muted">
                    صفحه {formatNumber(page)} از {formatNumber(data.totalPages)}
                  </span>
                  <Button variant="secondary" disabled={page >= data.totalPages} onClick={() => setPage((p) => p + 1)}>
                    بعدی
                  </Button>
                </div>
              )}
            </div>
          )}
        </>
      )}

      <Modal
        open={Boolean(detail)}
        onClose={() => setDetail(null)}
        title={detail?.name ?? 'جزئیات کالا'}
        description={detail?.groupName}
        size="lg"
        icon={
          <span className="flex size-10 items-center justify-center rounded-2xl bg-primary-soft text-primary">
            <Package className="size-5" aria-hidden />
          </span>
        }
      >
        {detail && (
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <ProductThumb logoUrl={detail.logoUrl} groupImageUrl={detail.groupImageUrl} alt={detail.name} className="size-20 rounded-xl" />
              <div className="min-w-0">
                <p className="text-base font-bold text-fg">{detail.name}</p>
                <p className="mt-0.5 flex items-center gap-1.5 text-sm text-muted">
                  <Layers className="size-3.5 shrink-0" aria-hidden />
                  {detail.groupName}
                </p>
              </div>
            </div>
            {detail.imageUrls.length > 0 && (
              <ul className="flex gap-2 overflow-x-auto pb-1">
                {detail.imageUrls.map((url) => (
                  <li key={url} className="size-24 shrink-0 overflow-hidden rounded-xl border border-line bg-surface-2">
                    <img src={assetUrl(url) ?? ''} alt={detail.name} loading="lazy" className="size-full object-contain" />
                  </li>
                ))}
              </ul>
            )}
            <dl className="grid grid-cols-2 gap-2">
              <DetailField icon={Tag} label="قیمت هر کیلوگرم" accent>
                {detail.pricePerKg ? formatRial(detail.pricePerKg) : '—'}
              </DetailField>
              <DetailField icon={Wallet} label="قیمت هر بسته" accent>
                {bundlePrice(detail) ? formatRial(bundlePrice(detail) as number) : 'قیمت ثبت نشده'}
              </DetailField>
              <DetailField icon={Scale} label="وزن تقریبی هر بسته">
                {formatKg(detail.bundleWeightKg)}
              </DetailField>
              <DetailField icon={Boxes} label="تعداد در هر بسته">
                {detail.piecesPerBundle ? `${formatNumber(detail.piecesPerBundle)} عدد` : '—'}
              </DetailField>
              <DetailField icon={Layers} label="گروه کالا" wide={!detail.dimensions}>
                {detail.groupName}
              </DetailField>
              {detail.dimensions && (
                <DetailField icon={Ruler} label="ابعاد">
                  <span dir="ltr">{detail.dimensions}</span>
                </DetailField>
              )}
              {detail.priceEffectiveAt && (
                <DetailField icon={CalendarDays} label="تاریخ قیمت" wide>
                  {formatJalaliDate(detail.priceEffectiveAt)}
                </DetailField>
              )}
            </dl>
            <div className="flex flex-wrap items-center justify-between gap-2">
              {detail.orderable && (
                <Button icon={<ShoppingCart className="size-4" />} onClick={() => navigate(`/portal/orders/new?product=${detail.id}`)}>
                  سفارش
                </Button>
              )}
              <Button
                variant="outline"
                className={detail.orderable ? undefined : 'ms-auto'}
                icon={<LineChart className="size-4" />}
                onClick={() => {
                  setChart(detail)
                  setDetail(null)
                }}
              >
                نمودار قیمت
              </Button>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={Boolean(gallery)} onClose={() => setGallery(null)} title={gallery?.name ?? 'تصاویر کالا'} size="lg">
        <ul className="grid gap-3 sm:grid-cols-2">
          {[...(gallery?.logoUrl ? [gallery.logoUrl] : []), ...(gallery?.imageUrls ?? [])].map((url) => (
            <li key={url} className="overflow-hidden rounded-xl border border-line bg-surface-2">
              <img src={assetUrl(url) ?? ''} alt={gallery?.name ?? ''} loading="lazy" className="aspect-square size-full object-contain" />
            </li>
          ))}
        </ul>
      </Modal>
      <PriceHistoryModal open={Boolean(chart)} onClose={() => setChart(null)} product={chart} mode="buyer" />
    </>
  )
}
