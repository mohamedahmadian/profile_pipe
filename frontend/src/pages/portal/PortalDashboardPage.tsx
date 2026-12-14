import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { motion } from 'framer-motion'
import {
  AlertTriangle,
  ArrowLeft,
  Banknote,
  CheckCircle2,
  ClipboardList,
  CreditCard,
  LayoutDashboard,
  Package,
  PackageSearch,
  Scale,
  ShoppingCart,
  Store,
  Timer,
  Truck,
  Wallet,
  type LucideIcon,
} from 'lucide-react'
import { portalApi, portalOrdersApi } from '@/api/services'
import { OrderStatusBadge } from '@/components/orders/OrderStepper'
import { ProductThumb } from '@/components/catalog/ProductThumb'
import { Button } from '@/components/ui/Button'
import { Card, CardHeader } from '@/components/ui/Card'
import { ErrorState } from '@/components/ui/ErrorState'
import { EmptyState, Skeleton } from '@/components/ui/Feedback'
import { PageHeader } from '@/components/ui/PageHeader'
import { useAuth } from '@/context/AuthContext'
import { queryKeys } from '@/hooks/queries'
import { formatJalaliDate, formatJalaliDateTime } from '@/lib/date'
import { formatKg, formatNumber, formatRial } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { PortalDashboard } from '@/types'

type Attention = PortalDashboard['attention'][number]

const ATTENTION_META: Record<Attention['kind'], { icon: LucideIcon; title: string; hint: string; tone: string }> = {
  PAY: { icon: CreditCard, title: 'پرداخت سفارش', hint: 'برای ادامه روند، مبلغ سفارش را پرداخت کنید', tone: 'bg-warning-soft text-warning-fg' },
  DRIVER: { icon: Truck, title: 'معرفی راننده', hint: 'حواله صادر شده؛ راننده تاییدشده‌ای ثبت نشده است', tone: 'bg-info-soft text-info-fg' },
  SETTLE: { icon: Wallet, title: 'تسویه نهایی', hint: 'پس از توزین، مانده را پرداخت کنید', tone: 'bg-danger-soft text-danger-fg' },
}

const weekLabel = (iso: string) => new Date(iso).toLocaleDateString('fa-IR', { month: 'short', day: 'numeric' })

function StatCard({ label, value, hint, icon: Icon, index }: { label: string; value: string; hint?: string; icon: LucideIcon; index: number }) {
  return (
    <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: index * 0.06, duration: 0.3 }}>
      <Card className="h-full p-4 sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[13px] text-muted">{label}</p>
            <p className="mt-1 truncate text-xl font-extrabold text-fg sm:text-2xl">{value}</p>
            {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
          </div>
          <div className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-primary-soft text-primary">
            <Icon className="size-5" strokeWidth={1.9} aria-hidden />
          </div>
        </div>
      </Card>
    </motion.div>
  )
}

function Bars({ data }: { data: { label: string; value: number; display: string }[] }) {
  const max = Math.max(1, ...data.map((d) => d.value))
  return (
    <div className="flex h-44 items-end gap-2 px-5 pb-4 pt-6" role="img" aria-label="نمودار خرید هفتگی">
      {data.map((d, i) => {
        const percent = d.value > 0 ? Math.max(6, Math.round((d.value / max) * 100)) : 0
        return (
          <div key={d.label + i} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1.5" title={`${d.label}: ${d.display}`}>
            <div className="flex w-full flex-1 items-end">
              <motion.div
                className={cn('w-full rounded-t-lg', d.value > 0 ? 'bg-brand-gradient' : 'bg-surface-2')}
                initial={{ height: 0 }}
                animate={{ height: d.value > 0 ? `${percent}%` : '4px' }}
                transition={{ duration: 0.6, delay: 0.1 + i * 0.05, ease: 'easeOut' }}
              />
            </div>
            <span className="max-w-full truncate text-[10px] text-muted">{d.label}</span>
          </div>
        )
      })}
    </div>
  )
}

export default function PortalDashboardPage() {
  const { user } = useAuth()
  const dashboard = useQuery({
    queryKey: [...queryKeys.portal, 'dashboard'],
    queryFn: portalApi.dashboard,
    staleTime: 0,
    refetchOnMount: 'always',
  })
  const recent = useQuery({
    queryKey: [...queryKeys.portal, 'orders', 'recent'],
    queryFn: () => portalOrdersApi.page({ page: 1, pageSize: 5, sortBy: 'createdAt', sortDir: 'desc' }),
    staleTime: 0,
    refetchOnMount: 'always',
  })
  const products = useQuery({ queryKey: [...queryKeys.portal, 'products'], queryFn: portalApi.products })

  const header = (
    <PageHeader
      icon={LayoutDashboard}
      title="داشبورد"
      description={`${user?.fullName ?? ''} عزیز، خوش آمدید؛ خلاصه‌ای از خریدها و وضعیت حساب شما`}
      actions={
        <Link to="/portal/orders/new" className="max-sm:w-full">
          <Button icon={<ShoppingCart className="size-4" />} className="max-sm:w-full">
            ثبت سفارش جدید
          </Button>
        </Link>
      }
    />
  )

  if (dashboard.isError) {
    return (
      <>
        {header}
        <ErrorState error={dashboard.error} onRetry={() => void dashboard.refetch()} />
      </>
    )
  }

  const data = dashboard.data
  if (dashboard.isLoading || !data) {
    return (
      <>
        {header}
        <Skeleton className="mb-4 h-32 rounded-2xl" />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-28 rounded-2xl" />
          ))}
        </div>
      </>
    )
  }

  const balance = data.customer.balance
  const tone = balance > 0 ? 'credit' : balance < 0 ? 'debt' : 'zero'
  const statusMax = Math.max(1, ...data.byStatus.map((s) => s.count))
  const productMax = Math.max(1, ...data.topProducts.map((p) => p.amount))
  const priced = (products.data ?? []).filter((p) => p.orderable).slice(0, 6)

  return (
    <>
      {header}

      {/* Account balance + attention */}
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="bg-brand-gradient relative overflow-hidden rounded-2xl p-5 text-white shadow-pop sm:p-6">
          <div className="pointer-events-none absolute -start-10 -top-10 size-40 rounded-full bg-white/10 blur-2xl" aria-hidden />
          <div className="relative">
            <p className="flex items-center gap-2 text-[13px] opacity-90">
              <Wallet className="size-4" aria-hidden />
              {tone === 'credit' ? 'مانده بستانکاری شما' : tone === 'debt' ? 'مانده بدهی شما' : 'مانده حساب'}
            </p>
            <p className="mt-2 text-3xl font-extrabold">{formatRial(Math.abs(balance))}</p>
            <p className="mt-2 text-xs leading-6 opacity-90">
              {tone === 'credit'
                ? 'این مبلغ را می‌توانید هنگام پرداخت سفارش بعدی از اعتبار حساب کسر کنید.'
                : tone === 'debt'
                  ? 'لطفاً مبلغ را در اولین فرصت تسویه کنید.'
                  : 'حساب شما تسویه است.'}
            </p>
            <Link to="/portal/account" className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-3 py-1.5 text-xs font-medium transition hover:bg-white/25">
              گردش حساب
              <ArrowLeft className="size-3.5" aria-hidden />
            </Link>
          </div>
        </div>

        <Card className="lg:col-span-2">
          <CardHeader
            title="نیازمند اقدام شما"
            description="سفارش‌هایی که برای ادامه روند منتظر شما هستند"
            icon={<AlertTriangle className="size-5" />}
          />
          {data.attention.length === 0 ? (
            <EmptyState icon={CheckCircle2} title="همه چیز مرتب است" description="در حال حاضر سفارشی منتظر اقدام شما نیست." />
          ) : (
            <ul className="divide-y divide-line">
              {data.attention.map((a) => {
                const meta = ATTENTION_META[a.kind]
                const Icon = meta.icon
                return (
                  <li key={`${a.kind}-${a.orderId}`}>
                    <Link to={`/portal/orders/${a.orderId}`} className="flex items-center gap-3 px-5 py-3 transition hover:bg-surface-2">
                      <span className={cn('flex size-10 shrink-0 items-center justify-center rounded-xl', meta.tone)}>
                        <Icon className="size-5" aria-hidden />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-bold text-fg">
                          {meta.title} · سفارش #{formatNumber(a.orderNumber)}
                        </p>
                        <p className="truncate text-xs text-muted">
                          {meta.hint}
                          {a.expiresAt && <> · اعتبار قیمت تا {formatJalaliDateTime(a.expiresAt)}</>}
                        </p>
                      </div>
                      {a.amount !== null && a.amount > 0 && <span className="shrink-0 text-sm font-extrabold text-fg">{formatRial(a.amount)}</span>}
                      <ArrowLeft className="size-4 shrink-0 text-muted" aria-hidden />
                    </Link>
                  </li>
                )
              })}
            </ul>
          )}
        </Card>
      </div>

      {/* Stats */}
      <div className="mt-4 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard index={0} label="کل سفارش‌ها" value={formatNumber(data.counts.total)} hint={`${formatNumber(data.counts.canceled)} لغو شده`} icon={ClipboardList} />
        <StatCard index={1} label="سفارش‌های جاری" value={formatNumber(data.counts.active)} hint={`${formatNumber(data.counts.completed)} تکمیل‌شده`} icon={Timer} />
        <StatCard
          index={2}
          label="مجموع خرید"
          value={formatRial(data.totals.amount)}
          hint={`۳۰ روز اخیر: ${formatRial(data.totals.last30Amount)}`}
          icon={Banknote}
        />
        <StatCard
          index={3}
          label="مجموع وزن خرید"
          value={formatKg(Math.round(data.totals.weightKg))}
          hint={data.totals.firstOrderAt ? `از ${formatJalaliDate(data.totals.firstOrderAt)}` : 'هنوز خریدی ثبت نشده'}
          icon={Scale}
        />
      </div>

      {/* Trend + status */}
      <div className="mt-4 grid gap-4 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader title="خرید هفتگی" description="مبلغ سفارش‌ها در ۸ هفته گذشته" icon={<Banknote className="size-5" />} />
          <Bars data={data.weekly.map((w) => ({ label: weekLabel(w.from), value: w.amount, display: formatRial(w.amount) }))} />
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader title="وضعیت سفارش‌ها" description="تعداد سفارش در هر مرحله" icon={<ClipboardList className="size-5" />} />
          {data.byStatus.length === 0 ? (
            <EmptyState icon={ShoppingCart} title="سفارشی ثبت نشده" description="پس از ثبت اولین سفارش، وضعیت آن اینجا نمایش داده می‌شود." />
          ) : (
            <ul className="space-y-3.5 p-5">
              {data.byStatus.map((s, i) => (
                <li key={s.status}>
                  <div className="mb-1.5 flex items-center justify-between gap-2 text-[13px]">
                    <OrderStatusBadge status={s.status} />
                    <span className="font-bold text-fg">{formatNumber(s.count)}</span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-surface-2">
                    <motion.div
                      className="bg-brand-gradient h-full rounded-full"
                      initial={{ width: 0 }}
                      animate={{ width: `${Math.round((s.count / statusMax) * 100)}%` }}
                      transition={{ duration: 0.6, delay: 0.1 + i * 0.06, ease: 'easeOut' }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {/* Recent orders + top products */}
      <div className="mt-4 grid gap-4 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader
            title="آخرین سفارش‌ها"
            icon={<ShoppingCart className="size-5" />}
            action={
              <Link to="/portal/orders" className="text-xs font-medium text-primary hover:underline">
                مشاهده همه
              </Link>
            }
          />
          {recent.isLoading ? (
            <div className="space-y-3 p-5">
              {[0, 1, 2].map((i) => (
                <Skeleton key={i} className="h-12" />
              ))}
            </div>
          ) : !recent.data || recent.data.items.length === 0 ? (
            <EmptyState
              icon={ShoppingCart}
              title="سفارشی ثبت نشده"
              description="اولین سفارش خود را از فروشگاه محصولات ثبت کنید."
              action={
                <Link to="/portal/orders/new">
                  <Button size="sm">ثبت سفارش</Button>
                </Link>
              }
            />
          ) : (
            <ul className="divide-y divide-line">
              {recent.data.items.map((o) => (
                <li key={o.id}>
                  <Link to={`/portal/orders/${o.id}`} className="flex items-center gap-3 px-5 py-3 transition hover:bg-surface-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-extrabold text-fg">سفارش #{formatNumber(o.number)}</span>
                        <OrderStatusBadge status={o.status} />
                      </div>
                      <p className="mt-1 truncate text-xs text-muted">{o.itemsSummary.join('، ')}</p>
                    </div>
                    <div className="shrink-0 text-end">
                      <p className="text-sm font-extrabold text-fg">{formatRial(o.finalPayable ?? o.payableAmount)}</p>
                      <p className="text-[11px] text-muted">{formatJalaliDate(o.createdAt)}</p>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader title="پرخریدترین کالاها" description="بر اساس مبلغ خرید شما" icon={<Package className="size-5" />} />
          {data.topProducts.length === 0 ? (
            <EmptyState icon={PackageSearch} title="هنوز خریدی ثبت نشده" description="کالاهای پرخرید شما اینجا نمایش داده می‌شوند." />
          ) : (
            <ul className="space-y-4 p-5">
              {data.topProducts.map((p, i) => (
                <li key={p.productId}>
                  <div className="mb-1.5 flex items-center justify-between gap-2 text-[13px]">
                    <span className="truncate font-medium text-fg">{p.name}</span>
                    <span className="shrink-0 text-xs text-muted">
                      {formatNumber(p.bundleCount)} بسته · {formatKg(Math.round(p.weightKg))}
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-surface-2">
                    <motion.div
                      className="bg-brand-gradient h-full rounded-full"
                      initial={{ width: 0 }}
                      animate={{ width: `${Math.round((p.amount / productMax) * 100)}%` }}
                      transition={{ duration: 0.6, delay: 0.1 + i * 0.06, ease: 'easeOut' }}
                    />
                  </div>
                  <p className="mt-1 text-[11px] text-muted">{formatRial(p.amount)}</p>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {/* Store preview + drivers */}
      <div className="mt-4 grid gap-4 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader
            title="فروشگاه محصولات"
            description="قیمت امروز چند کالای قابل سفارش"
            icon={<Store className="size-5" />}
            action={
              <Link to="/portal/products" className="text-xs font-medium text-primary hover:underline">
                مشاهده فروشگاه
              </Link>
            }
          />
          {products.isLoading ? (
            <div className="grid gap-3 p-5 sm:grid-cols-2">
              {[0, 1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-16 rounded-xl" />
              ))}
            </div>
          ) : priced.length === 0 ? (
            <EmptyState icon={PackageSearch} title="کالای قابل سفارشی موجود نیست" description="پس از ثبت قیمت روز، کالاها اینجا نمایش داده می‌شوند." />
          ) : (
            <ul className="grid gap-3 p-4 sm:grid-cols-2">
              {priced.map((p) => (
                <li key={p.id}>
                  <Link to={`/portal/orders/new?product=${p.id}`} className="flex items-center gap-3 rounded-xl border border-line p-3 transition hover:border-primary/50 hover:bg-surface-2">
                    <ProductThumb logoUrl={p.logoUrl} groupImageUrl={p.groupImageUrl} alt={p.name} className="size-12 rounded-lg" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-bold text-fg">{p.name}</p>
                      <p className="text-xs text-muted">
                        {formatNumber(p.pricePerKg)} <span className="text-[10px]">ریال / کیلو</span>
                      </p>
                    </div>
                    <ShoppingCart className="size-4 shrink-0 text-primary" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader title="رانندگان من" description="رانندگان ذخیره‌شده برای معرفی سریع" icon={<Truck className="size-5" />} />
          <div className="flex items-center justify-between gap-3 p-5">
            <div>
              <p className="text-3xl font-extrabold text-fg">{formatNumber(data.savedDrivers)}</p>
              <p className="text-xs text-muted">راننده ذخیره‌شده</p>
            </div>
            <Link to="/portal/drivers">
              <Button variant="secondary" icon={<Truck className="size-4" />}>
                مدیریت رانندگان
              </Button>
            </Link>
          </div>
        </Card>
      </div>
    </>
  )
}
