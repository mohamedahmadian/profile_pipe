import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Clock, Images, LineChart, PackageSearch, Search, ShoppingCart, Store } from 'lucide-react'
import { portalApi, salesApi } from '@/api/services'
import { PriceHistoryModal } from '@/components/catalog/PriceHistoryModal'
import { ProductThumb } from '@/components/catalog/ProductThumb'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { ErrorState } from '@/components/ui/ErrorState'
import { EmptyState, Skeleton } from '@/components/ui/Feedback'
import { Input } from '@/components/ui/Field'
import { Modal } from '@/components/ui/Modal'
import { PageHeader } from '@/components/ui/PageHeader'
import { queryKeys } from '@/hooks/queries'
import { formatJalaliDate } from '@/lib/date'
import { formatKg, formatNumber, formatRial, toLatinDigits } from '@/lib/format'
import { assetUrl, cn } from '@/lib/utils'
import type { PortalProduct } from '@/types'

function bundlePrice(p: PortalProduct): number | null {
  return p.pricePerKg && p.bundleWeightKg ? Math.round(p.pricePerKg * p.bundleWeightKg) : null
}

function DetailRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 py-2.5 text-sm">
      <dt className="text-muted">{label}</dt>
      <dd className="font-bold text-fg">{children}</dd>
    </div>
  )
}

export default function PortalProductsPage() {
  const navigate = useNavigate()
  const [detail, setDetail] = useState<PortalProduct | null>(null)
  const [search, setSearch] = useState('')
  const [group, setGroup] = useState('')
  const [chart, setChart] = useState<PortalProduct | null>(null)
  const [gallery, setGallery] = useState<PortalProduct | null>(null)
  const { data: products, isLoading, error, refetch } = useQuery({ queryKey: [...queryKeys.portal, 'products'], queryFn: portalApi.products })
  const { data: info } = useQuery({ queryKey: queryKeys.salesInfo, queryFn: salesApi.info })

  const groups = useMemo(() => [...new Set((products ?? []).map((p) => p.groupName))], [products])
  const visible = useMemo(() => {
    const term = toLatinDigits(search).trim().toLowerCase().replace(/\s+/g, '')
    return (products ?? []).filter(
      (p) => (!group || p.groupName === group) && (!term || toLatinDigits(p.name).toLowerCase().replace(/\s+/g, '').includes(term)),
    )
  }, [products, group, search])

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

      {info?.priceExpiryTime && (
        <p className="mb-4 flex items-center gap-2 rounded-xl bg-warning-soft px-4 py-2.5 text-[13px] text-warning-fg">
          <Clock className="size-4 shrink-0" aria-hidden />
          قیمت‌های روز تا ساعت {info.priceExpiryTime.replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)])} معتبر است.
        </p>
      )}

      <div className="mb-4 space-y-3">
        <Input aria-label="جستجوی کالا" placeholder="جستجوی کالا..." startIcon={<Search className="size-4" />} value={search} onChange={(e) => setSearch(e.target.value)} />
        {groups.length > 1 && (
          <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0" role="tablist" aria-label="گروه کالا">
            {['', ...groups].map((g) => (
              <button
                key={g || 'all'}
                type="button"
                role="tab"
                aria-selected={group === g}
                onClick={() => setGroup(g)}
                className={cn(
                  'shrink-0 rounded-full border px-3.5 py-1.5 text-[13px] font-medium transition',
                  group === g ? 'border-primary bg-primary text-primary-fg' : 'border-line bg-surface text-muted hover:border-primary/50 hover:text-fg',
                )}
              >
                {g || 'همه'}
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
      ) : visible.length === 0 ? (
        <Card>
          <EmptyState icon={PackageSearch} title="کالایی پیدا نشد" description="عبارت جستجو یا گروه را تغییر دهید." />
        </Card>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {visible.map((p) => (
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
                  <p className="mt-1 text-[11px] text-muted">
                    تعداد در هر بسته: <span className="font-bold text-fg">{p.piecesPerBundle ? formatNumber(p.piecesPerBundle) : '—'}</span>
                  </p>
                </div>
              </div>
              <div className="mt-3 flex items-center justify-between gap-2 border-t border-line pt-3 text-xs text-muted">
                <span>قیمت هر بسته</span>
                <span className="text-sm font-bold text-fg">{bundlePrice(p) ? formatRial(bundlePrice(p) as number) : 'قیمت ثبت نشده'}</span>
              </div>
              {p.orderable && (
                <Button
                  size="sm"
                  className="mt-3 w-full"
                  icon={<ShoppingCart className="size-4" />}
                  onClick={(e) => {
                    e.stopPropagation()
                    navigate(`/portal/orders/new?product=${p.id}`)
                  }}
                >
                  سفارش
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}

      <Modal open={Boolean(detail)} onClose={() => setDetail(null)} title={detail?.name ?? 'جزئیات کالا'} size="lg">
        {detail && (
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <ProductThumb logoUrl={detail.logoUrl} groupImageUrl={detail.groupImageUrl} alt={detail.name} className="size-20 rounded-xl" />
              <div className="min-w-0">
                <p className="text-base font-bold text-fg">{detail.name}</p>
                <p className="text-sm text-muted">{detail.groupName}</p>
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
            <dl className="divide-y divide-line rounded-xl border border-line px-4">
              <DetailRow label="گروه کالا">{detail.groupName}</DetailRow>
              {detail.dimensions && (
                <DetailRow label="ابعاد">
                  <span dir="ltr">{detail.dimensions}</span>
                </DetailRow>
              )}
              <DetailRow label="تعداد در هر بسته">{detail.piecesPerBundle ? formatNumber(detail.piecesPerBundle) : '—'}</DetailRow>
              <DetailRow label="وزن تقریبی هر بسته">{formatKg(detail.bundleWeightKg)}</DetailRow>
              <DetailRow label="قیمت هر کیلوگرم">{detail.pricePerKg ? formatRial(detail.pricePerKg) : '—'}</DetailRow>
              <DetailRow label="قیمت هر بسته">{bundlePrice(detail) ? formatRial(bundlePrice(detail) as number) : 'قیمت ثبت نشده'}</DetailRow>
              {detail.priceEffectiveAt && <DetailRow label="تاریخ قیمت">{formatJalaliDate(detail.priceEffectiveAt)}</DetailRow>}
            </dl>
            <div className="flex flex-wrap gap-2">
              {detail.orderable && (
                <Button icon={<ShoppingCart className="size-4" />} onClick={() => navigate(`/portal/orders/new?product=${detail.id}`)}>
                  سفارش
                </Button>
              )}
              <Button
                variant="secondary"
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
