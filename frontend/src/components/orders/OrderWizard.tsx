import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { ArrowRight, Check, Minus, PackageSearch, Plus, Ruler, Search, ShoppingCart, Trash2, UserPlus } from 'lucide-react'
import { getErrorMessage } from '@/api/client'
import { customersApi, ordersApi, portalApi, portalOrdersApi, productGroupsApi, productsApi, salesApi } from '@/api/services'
import { ProductThumb } from '@/components/catalog/ProductThumb'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { IconButton } from '@/components/ui/IconButton'
import { Badge, EmptyState, Skeleton } from '@/components/ui/Feedback'
import { Input, Textarea } from '@/components/ui/Field'
import { SearchableSelect } from '@/components/ui/SearchableSelect'
import { useAuth } from '@/context/AuthContext'
import { queryKeys } from '@/hooks/queries'
import { formatKg, formatNumber, formatRial, toLatinDigits } from '@/lib/format'
import { rialWords } from '@/lib/moneyWords'
import { kgToTonWords } from '@/lib/weightWords'
import { clearPortalCart, loadPortalCart, savePortalCart } from '@/lib/portalCart'
import { cn } from '@/lib/utils'
import { CustomerForm } from '@/pages/customers/CustomerForm'
import type { CustomerRecord, OrderDetail, Paged, PortalProduct, ProductRecord } from '@/types'
import { ORDER_KEYS } from './keys'
import { ProductDetailModal, ProductLink } from './ProductDetail'

interface WizardProduct {
  id: string
  name: string
  groupName: string
  pricePerKg: number | null
  bundleWeightKg: number | null
  piecesPerBundle: number | null
  dimensions: string | null
  logoUrl: string | null
  groupImageUrl: string | null
  orderable: boolean
}

const round3 = (n: number) => Math.round(n * 1000) / 1000
const MAX_BUNDLES = 100_000
const PAGE_SIZE = 12
const EMPTY_PRODUCTS: WizardProduct[] = []

function toWizardProduct(p: ProductRecord): WizardProduct {
  return {
    id: p.id,
    name: p.name,
    groupName: p.groupName,
    pricePerKg: p.pricePerKg,
    bundleWeightKg: p.bundleWeightKg,
    piecesPerBundle: p.piecesPerBundle,
    dimensions: p.dimensions,
    logoUrl: p.logoUrl,
    groupImageUrl: p.groupImageUrl,
    orderable: Boolean(p.isActive && p.pricePerKg && p.bundleWeightKg),
  }
}

function toWizardPortalProduct(p: PortalProduct): WizardProduct {
  return {
    id: p.id,
    name: p.name,
    groupName: p.groupName,
    pricePerKg: p.pricePerKg,
    bundleWeightKg: p.bundleWeightKg,
    piecesPerBundle: p.piecesPerBundle,
    dimensions: p.dimensions,
    logoUrl: p.logoUrl,
    groupImageUrl: p.groupImageUrl,
    orderable: p.orderable,
  }
}

export function QuantityStepper({ value, onChange, label }: { value: number; onChange: (value: number) => void; label: string }) {
  const set = (next: number) => onChange(Math.max(0, Math.min(MAX_BUNDLES, Math.floor(next) || 0)))
  return (
    <div className="inline-flex items-center rounded-xl border border-line bg-surface" role="group" aria-label={label}>
      <button
        type="button"
        onClick={() => set(value + 1)}
        aria-label="افزایش تعداد"
        className="flex size-11 items-center justify-center rounded-s-xl text-primary transition hover:bg-primary-soft active:scale-90"
      >
        <Plus className="size-4" />
      </button>
      <input
        value={value ? String(value) : ''}
        onChange={(event) => set(Number(toLatinDigits(event.target.value).replace(/\D/g, '')))}
        inputMode="numeric"
        dir="ltr"
        placeholder="0"
        aria-label={label}
        className="h-11 w-14 bg-transparent text-center text-base font-bold tabular-nums text-fg outline-none placeholder:text-muted/60"
      />
      <button
        type="button"
        onClick={() => set(value - 1)}
        disabled={value <= 0}
        aria-label="کاهش تعداد"
        className="flex size-11 items-center justify-center rounded-e-xl text-muted transition hover:bg-primary-soft hover:text-primary active:scale-90 disabled:opacity-40"
      >
        <Minus className="size-4" />
      </button>
    </div>
  )
}

interface Props {
  mode: 'staff' | 'buyer'
  onCreated: (order: OrderDetail) => void
  onCancel: () => void
  /** Product pre-selected with one bundle (e.g. coming from the price list). */
  initialProductId?: string | null
  /** Edit mode (buyer): the existing order whose items are changed; `onCreated` is called after saving. */
  order?: OrderDetail
  /** Buyer cart page: review step keeps the cart box and a back-to-products action. */
  cartPage?: boolean
}

type Step = 'customer' | 'items' | 'review'

export function OrderWizard({ mode, onCreated, onCancel, initialProductId, order, cartPage }: Props) {
  const buyer = mode === 'buyer'
  const editing = Boolean(order)
  const persistDraft = buyer && !editing
  const queryClient = useQueryClient()
  const { can, user } = useAuth()
  const userId = user?.id
  const prunedRef = useRef(false)
  const submittedRef = useRef(false)
  const [newCustomerOpen, setNewCustomerOpen] = useState(false)
  const [detailProduct, setDetailProduct] = useState<{ id: string; name: string } | null>(null)
  /** Customer created inside the wizard (kept until the customers list refetches). */
  const [createdCustomer, setCreatedCustomer] = useState<CustomerRecord | null>(null)
  const [step, setStep] = useState<Step>(buyer ? (cartPage ? 'review' : 'items') : 'customer')
  const [pageHeaderEl, setPageHeaderEl] = useState<HTMLElement | null>(null)
  const [pageHeaderStuck, setPageHeaderStuck] = useState(false)
  const [customerId, setCustomerId] = useState('')
  const [quantities, setQuantities] = useState<Record<string, number>>(() => {
    if (order) return Object.fromEntries(order.items.map((i) => [i.productId, i.bundleCount]))
    const saved = persistDraft && userId ? loadPortalCart(userId).quantities : {}
    if (initialProductId && !(saved[initialProductId] > 0)) return { ...saved, [initialProductId]: 1 }
    if (Object.keys(saved).length > 0) return saved
    return initialProductId ? { [initialProductId]: 1 } : {}
  })
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [groupId, setGroupId] = useState('')
  const [page, setPage] = useState(1)
  const [catalog, setCatalog] = useState<Record<string, WizardProduct>>({})
  const [note, setNote] = useState(() => order?.buyerNote ?? (persistDraft && userId ? loadPortalCart(userId).note : ''))

  const { data: info } = useQuery({ queryKey: queryKeys.salesInfo, queryFn: salesApi.info })
  const { data: customers } = useQuery({ queryKey: queryKeys.customers, queryFn: customersApi.list, enabled: !buyer })
  const productsQuery = useQuery({
    queryKey: [...queryKeys.products, 'wizard', mode, page, debouncedSearch, groupId],
    queryFn: async (): Promise<Paged<WizardProduct>> => {
      if (buyer) {
        const result = await portalApi.productsPage({
          page,
          pageSize: PAGE_SIZE,
          search: debouncedSearch || undefined,
          groupId: groupId || undefined,
        })
        return { ...result, items: result.items.map(toWizardPortalProduct) }
      }
      const result = await productsApi.page({
        page,
        pageSize: PAGE_SIZE,
        search: debouncedSearch || undefined,
        groupId: groupId || undefined,
        activeOnly: true,
      })
      return { ...result, items: result.items.map(toWizardProduct) }
    },
    placeholderData: keepPreviousData,
  })
  const { data: groupChips } = useQuery({
    queryKey: buyer ? [...queryKeys.portal, 'product-groups'] : queryKeys.productGroups,
    queryFn: async () => {
      if (buyer) return portalApi.productGroups()
      const groups = await productGroupsApi.list()
      return groups.filter((g) => g.isActive).map((g) => ({ id: g.id, name: g.name }))
    },
    enabled: buyer || can('product-groups.list'),
  })

  const pageItems = productsQuery.data?.items ?? EMPTY_PRODUCTS
  const selectedIds = useMemo(() => {
    const ids = new Set<string>()
    for (const [id, qty] of Object.entries(quantities)) if (qty > 0) ids.add(id)
    if (initialProductId) ids.add(initialProductId)
    return [...ids].sort()
  }, [quantities, initialProductId])
  const known = useMemo(() => {
    const next = { ...catalog }
    for (const product of pageItems) next[product.id] = product
    return next
  }, [catalog, pageItems])
  const missingIds = useMemo(() => selectedIds.filter((id) => !known[id]), [selectedIds, known])
  const lookupQuery = useQuery({
    queryKey: [...queryKeys.products, 'wizard-ids', mode, missingIds.join(',')],
    enabled: missingIds.length > 0,
    queryFn: async (): Promise<WizardProduct[]> => {
      if (buyer) return (await portalApi.productsByIds(missingIds)).map(toWizardPortalProduct)
      return (await productsApi.byIds(missingIds)).map(toWizardProduct)
    },
  })
  const productsById = useMemo(() => {
    const next = { ...known }
    for (const product of lookupQuery.data ?? []) next[product.id] = product
    return next
  }, [known, lookupQuery.data])

  useEffect(() => {
    const incoming = [...pageItems, ...(lookupQuery.data ?? [])]
    if (incoming.length === 0) return
    setCatalog((prev) => {
      let changed = false
      const next = { ...prev }
      for (const product of incoming) {
        if (next[product.id] !== product) {
          next[product.id] = product
          changed = true
        }
      }
      return changed ? next : prev
    })
  }, [pageItems, lookupQuery.data])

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
    if (productsQuery.data && page > productsQuery.data.totalPages) setPage(productsQuery.data.totalPages)
  }, [productsQuery.data, page])

  useEffect(() => {
    if (!persistDraft || !userId || submittedRef.current) return
    savePortalCart(userId, { quantities, note })
  }, [persistDraft, userId, quantities, note])

  useEffect(() => {
    if (!persistDraft || prunedRef.current) return
    const cartIds = Object.entries(quantities)
      .filter(([, qty]) => qty > 0)
      .map(([id]) => id)
    if (cartIds.length === 0) {
      prunedRef.current = true
      return
    }
    if (cartIds.some((id) => !productsById[id])) {
      if (lookupQuery.isError || lookupQuery.isFetching || (missingIds.length > 0 && !lookupQuery.isFetched)) return
    }
    prunedRef.current = true
    setQuantities((current) => {
      const next: Record<string, number> = {}
      let dropped = false
      for (const [id, qty] of Object.entries(current)) {
        if (qty > 0 && productsById[id]?.orderable) next[id] = qty
        else if (qty > 0) dropped = true
      }
      if (dropped) toast.error('بعضی کالاهای سبد دیگر قابل سفارش نیستند و حذف شدند.')
      return dropped ? next : current
    })
  }, [persistDraft, quantities, productsById, missingIds.length, lookupQuery.isFetched, lookupQuery.isFetching, lookupQuery.isError])

  const visible = pageItems

  const lines = useMemo(
    () =>
      Object.entries(quantities)
        .filter(([, qty]) => qty > 0)
        .flatMap(([id, bundleCount]) => {
          const product = productsById[id]
          if (!product?.orderable) return []
          const weight = round3((product.bundleWeightKg ?? 0) * bundleCount)
          return [{ product, bundleCount, weight, amount: Math.round(weight * (product.pricePerKg ?? 0)) }]
        }),
    [productsById, quantities],
  )
  const bundleTotal = lines.reduce((s, l) => s + l.bundleCount, 0)
  const subtotal = lines.reduce((s, l) => s + l.amount, 0)
  const vatPercent = info?.vatPercent ?? 0
  const vat = Math.round((subtotal * vatPercent) / 100)
  const payable = subtotal + vat

  const customerOptions = useMemo(() => {
    const all = [...(customers ?? [])]
    if (createdCustomer && !all.some((c) => c.id === createdCustomer.id)) all.unshift(createdCustomer)
    return all.filter((c) => c.isActive).map((c) => ({ value: c.id, label: c.name, hint: c.phone }))
  }, [customers, createdCustomer])
  const selectedCustomer = customers?.find((c) => c.id === customerId) ?? (createdCustomer?.id === customerId ? createdCustomer : undefined)

  const create = useMutation({
    mutationFn: () => {
      const body = {
        customerId: buyer ? undefined : customerId,
        items: lines.map((l) => ({ productId: l.product.id, bundleCount: l.bundleCount })),
        buyerNote: note.trim() || null,
      }
      if (order) return portalOrdersApi.update(order.id, body)
      return (buyer ? portalOrdersApi : ordersApi).create(body)
    },
    onSuccess: (saved) => {
      toast.success(editing ? 'سفارش ویرایش شد؛ مرحله بعد پرداخت است' : buyer ? 'سفارش شما ثبت شد؛ مرحله بعد پرداخت است' : 'سفارش ثبت شد')
      if (persistDraft && userId) {
        submittedRef.current = true
        clearPortalCart(userId)
      }
      for (const key of ORDER_KEYS) void queryClient.invalidateQueries({ queryKey: key })
      onCreated(saved)
    },
    onError: (error) => {
      toast.error(getErrorMessage(error))
      setStep('items')
    },
  })

  const steps: { key: Step; title: string }[] = [
    ...(buyer ? [] : [{ key: 'customer' as const, title: 'مشتری' }]),
    { key: 'items', title: 'انتخاب کالا' },
    { key: 'review', title: 'پیش‌فاکتور' },
  ]
  const stepIndex = steps.findIndex((s) => s.key === step)

  useEffect(() => {
    setPageHeaderEl(document.getElementById('order-page-header'))
  }, [])

  useEffect(() => {
    if (!pageHeaderEl) return
    const observer = new IntersectionObserver(([entry]) => setPageHeaderStuck(!entry.isIntersecting), {
      rootMargin: '-72px 0px 0px 0px',
      threshold: 0,
    })
    observer.observe(pageHeaderEl)
    return () => observer.disconnect()
  }, [pageHeaderEl])

  const cartSummary = (
    <>
      <div className="flex items-center gap-2">
        <span className={cn('flex size-8 shrink-0 items-center justify-center rounded-lg', lines.length ? 'bg-primary text-primary-fg' : 'bg-surface-2 text-muted')}>
          <ShoppingCart className="size-4" aria-hidden />
        </span>
        <h2 className="text-sm font-bold text-fg">سبد خرید</h2>
        {lines.length > 0 && <span className="rounded-full bg-primary-soft px-2 py-0.5 text-[11px] font-bold text-primary">{formatNumber(lines.length)} کالا</span>}
      </div>
      {lines.length === 0 ? (
        <p className="mt-2 rounded-xl bg-surface-2 px-3 py-2.5 text-center text-[13px] text-muted">سبد خرید خالی است؛ با دکمه افزودن، کالا را به سبد اضافه کنید.</p>
      ) : (
        <dl className="mt-2 grid grid-cols-3 gap-2 text-center">
          <div className="rounded-xl bg-surface-2 px-2 py-1.5">
            <dt className="text-[11px] text-muted">تعداد کالا</dt>
            <dd className="text-sm font-extrabold text-fg">{formatNumber(lines.length)}</dd>
          </div>
          <div className="rounded-xl bg-surface-2 px-2 py-1.5">
            <dt className="text-[11px] text-muted">تعداد بسته</dt>
            <dd className="text-sm font-extrabold text-fg">{formatNumber(bundleTotal)}</dd>
          </div>
          <div className="min-w-0 rounded-xl bg-primary-soft px-2 py-1.5">
            <dt className="text-[11px] text-muted">قیمت (تقریبی)</dt>
            <dd className="truncate text-sm font-extrabold text-fg">{formatRial(payable)}</dd>
          </div>
        </dl>
      )}
      <div className="mt-3 flex flex-col-reverse gap-2 sm:flex-row sm:justify-center">
        {!buyer && (
          <Button variant="secondary" className="max-sm:w-full" icon={<ArrowRight className="size-4" />} onClick={() => setStep('customer')}>
            مشتری
          </Button>
        )}
        {cartPage && step === 'review' ? (
          <Button variant="secondary" size="lg" className="max-sm:w-full" icon={<ArrowRight className="size-4" />} onClick={() => setStep('items')}>
            بازگشت و انتخاب کالاها
          </Button>
        ) : (
          <Button size="lg" className="max-sm:w-full sm:min-w-52 animate-pulse" disabled={lines.length === 0} icon={<ShoppingCart className="size-4" />} onClick={() => setStep('review')}>
            مشاهده سبد خرید و پرداخت
          </Button>
        )}
      </div>
    </>
  )

  const headerCart = (
    <div className="flex w-full items-center gap-3 rounded-2xl border border-line bg-surface/95 px-3.5 py-2.5 shadow-pop backdrop-blur-xl">
      <span className={cn('flex size-10 shrink-0 items-center justify-center rounded-xl', lines.length ? 'bg-primary text-primary-fg' : 'bg-surface-2 text-muted')}>
        <ShoppingCart className="size-5" aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-bold text-fg">
          سبد خرید
          {lines.length > 0 && <span className="ms-1 font-medium text-muted">{formatNumber(lines.length)} کالا · {formatNumber(bundleTotal)} بسته</span>}
        </p>
        <p className="truncate text-[13px] text-muted">{lines.length ? formatRial(payable) : 'خالی'}</p>
      </div>
      {!buyer && (
        <Button variant="secondary" size="sm" icon={<ArrowRight className="size-3.5" />} onClick={() => setStep('customer')}>
          مشتری
        </Button>
      )}
      {step === 'review' && cartPage ? (
        <Button variant="secondary" className="shrink-0 whitespace-nowrap" icon={<ArrowRight className="size-4" />} onClick={() => setStep('items')}>
          بازگشت و انتخاب کالاها
        </Button>
      ) : (
        <Button className="shrink-0 animate-pulse whitespace-nowrap" disabled={lines.length === 0} onClick={() => setStep('review')}>
          مشاهده سبد خرید و پرداخت
        </Button>
      )}
    </div>
  )

  return (
    <div className={cn((step === 'items' || (step === 'review' && (cartPage || buyer))) && 'pb-64 lg:pb-0')}>
      {/* Progress */}
      <ol className="mx-auto mb-5 flex max-w-md items-center justify-center gap-2" aria-label="مراحل ثبت سفارش">
        {steps.map((s, index) => (
          <li key={s.key} className={cn('flex items-center gap-2', index < steps.length - 1 && 'flex-1')} aria-current={index === stepIndex ? 'step' : undefined}>
            <span
              className={cn(
                'flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-bold transition',
                index < stepIndex && 'bg-success text-white',
                index === stepIndex && 'bg-primary text-primary-fg shadow-[0_0_0_4px_rgb(99_102_241/0.18)]',
                index > stepIndex && 'bg-line text-muted',
              )}
            >
              {index < stepIndex ? <Check className="size-4" strokeWidth={3} /> : formatNumber(index + 1)}
            </span>
            <span className={cn('text-[13px] font-medium', index === stepIndex ? 'text-fg' : 'text-muted')}>{s.title}</span>
            {index < steps.length - 1 && <span className={cn('h-0.5 flex-1 rounded-full', index < stepIndex ? 'bg-success' : 'bg-line')} aria-hidden />}
          </li>
        ))}
      </ol>

      {step === 'customer' && (
        <Card className="space-y-4 p-4 sm:p-5">
          <div>
            <h2 className="text-base font-bold text-fg">سفارش برای کدام مشتری ثبت شود؟</h2>
            <p className="mt-1 text-[13px] text-muted">وضعیت سفارش از طریق پیامک به شماره موبایل مشتری اطلاع داده می‌شود.</p>
          </div>
          <SearchableSelect
            label="مشتری"
            required
            options={customerOptions}
            value={customerId}
            onChange={setCustomerId}
            placeholder="انتخاب مشتری"
            searchPlaceholder="جستجوی نام یا موبایل..."
          />
          {can('customers.create') && (
            <Button variant="secondary" icon={<UserPlus className="size-4" />} onClick={() => setNewCustomerOpen(true)}>
              ثبت مشتری جدید
            </Button>
          )}
          {selectedCustomer && (
            <div className="rounded-xl bg-surface-2 px-4 py-3 text-sm">
              <p className="font-bold text-fg">{selectedCustomer.name}</p>
              <p dir="ltr" className="text-start text-muted">
                {selectedCustomer.phone}
              </p>
            </div>
          )}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-center">
            <Button variant="dangerSoft" onClick={onCancel}>
              انصراف
            </Button>
            <Button disabled={!customerId} onClick={() => setStep('items')}>
              ادامه و انتخاب کالا
            </Button>
          </div>
        </Card>
      )}

      {!buyer && (
        <CustomerForm
          open={newCustomerOpen}
          record={null}
          onClose={() => setNewCustomerOpen(false)}
          onSaved={(customer) => {
            setCreatedCustomer(customer)
            setCustomerId(customer.id)
          }}
        />
      )}

      {step === 'items' && (
        <>
          {/* Desktop: compact cart sits on the «ثبت سفارش» card, then stays floating while scrolling. */}
          {pageHeaderEl &&
            !pageHeaderStuck &&
            createPortal(
              cartPage ? (
                <div className="absolute end-4 top-1/2 z-10 hidden -translate-y-1/2 lg:block sm:end-5">
                  <Button className="animate-pulse" disabled={lines.length === 0} onClick={() => setStep('review')}>
                    مشاهده سبد خرید و پرداخت
                  </Button>
                </div>
              ) : (
                <div className="absolute end-4 top-1/2 z-10 hidden w-[42%] -translate-y-1/2 lg:block sm:end-5">{headerCart}</div>
              ),
              pageHeaderEl,
            )}
          {pageHeaderStuck &&
            createPortal(
              <div className="pointer-events-none fixed inset-x-0 top-[4.5rem] z-20 hidden lg:block lg:ps-72">
                <div className="mx-auto flex w-full max-w-[1500px] justify-end px-4 sm:px-6 lg:px-8">
                  <div className={cn('pointer-events-auto', !cartPage && 'w-[42%]')}>
                    {cartPage ? (
                      <Button className="animate-pulse" disabled={lines.length === 0} onClick={() => setStep('review')}>
                        مشاهده سبد خرید و پرداخت
                      </Button>
                    ) : (
                      headerCart
                    )}
                  </div>
                </div>
              </div>,
              document.body,
            )}

          <div className="mb-4 space-y-3">
            <Input
              aria-label="جستجوی کالا"
              placeholder="جستجوی کالا (مثلاً قوطی 40×60)"
              startIcon={<Search className="size-4" />}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
            {(groupChips?.length ?? 0) > 1 && (
              <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0" role="tablist" aria-label="گروه کالا">
                {[{ id: '', name: 'همه' }, ...(groupChips ?? [])].map((g) => (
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

          {productsQuery.isLoading ? (
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {[0, 1, 2].map((i) => (
                <Skeleton key={i} className="h-44 rounded-2xl" />
              ))}
            </div>
          ) : visible.length === 0 ? (
            <Card>
              <EmptyState icon={PackageSearch} title="کالایی پیدا نشد" description="عبارت جستجو یا گروه را تغییر دهید." />
            </Card>
          ) : (
            <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {visible.map((product) => {
                const qty = quantities[product.id] ?? 0
                const perBundle = product.bundleWeightKg && product.pricePerKg ? Math.round(product.bundleWeightKg * product.pricePerKg) : null
                return (
                  <li
                    key={product.id}
                    className={cn(
                      'group flex flex-col overflow-hidden rounded-2xl border bg-surface shadow-card transition',
                      qty > 0 ? 'border-primary ring-2 ring-primary/20' : 'border-line',
                      product.orderable ? 'cursor-pointer select-none hover:-translate-y-0.5 hover:border-primary/60 hover:shadow-pop' : 'opacity-60',
                    )}
                    onClick={
                      product.orderable
                        ? (event) => {
                            if ((event.target as HTMLElement).closest('button, a, [role="group"]')) return
                            setQuantities((q) => ({ ...q, [product.id]: Math.min(MAX_BUNDLES, (q[product.id] ?? 0) + 1) }))
                          }
                        : undefined
                    }
                  >
                    <div className="flex flex-1 flex-col p-4">
                      {/* Header: small picture, name, group */}
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex min-w-0 items-start gap-3">
                          <ProductThumb logoUrl={product.logoUrl} groupImageUrl={product.groupImageUrl} alt={product.name} className="size-14 rounded-xl" />
                          <div className="min-w-0">
                            <h3 className="text-sm font-bold leading-6 text-fg">
                              <ProductLink productId={product.id} name={product.name} mode={mode} />
                            </h3>
                            <p className="text-xs text-muted">{product.groupName}</p>
                          </div>
                        </div>
                        {qty > 0 && (
                          <div className="flex shrink-0 items-center gap-1">
                            <span className="inline-flex items-center gap-1 rounded-full bg-primary px-2.5 py-1 text-xs font-bold text-primary-fg">
                              <Check className="size-3.5" strokeWidth={3} aria-hidden />
                              {formatNumber(qty)} بسته
                            </span>
                            <IconButton
                              label="حذف از سبد"
                              tone="danger"
                              className="size-9 bg-danger-soft text-danger hover:bg-danger/15 hover:text-danger-fg"
                              onClick={(event) => {
                                event.stopPropagation()
                                setQuantities((q) => ({ ...q, [product.id]: 0 }))
                              }}
                            >
                              <Trash2 className="size-[18px]" strokeWidth={2.2} />
                            </IconButton>
                          </div>
                        )}
                      </div>
                      <div className="mt-3 flex items-end justify-between gap-2">
                        <div>
                          <p className="text-[11px] text-muted">قیمت هر کیلوگرم</p>
                          <p className="text-xl font-extrabold text-fg">
                            {product.pricePerKg ? formatNumber(product.pricePerKg) : '—'} <span className="text-xs font-medium text-muted">ریال</span>
                          </p>
                        </div>
                        <div className="text-end">
                          <p className="text-[11px] text-muted">وزن تقریبی هر بسته</p>
                          <p className="text-sm font-bold text-fg">{formatKg(product.bundleWeightKg)}</p>
                          {kgToTonWords(product.bundleWeightKg) && (
                            <Badge tone="info" className="mt-1">
                              {kgToTonWords(product.bundleWeightKg)}
                            </Badge>
                          )}
                          <p className="mt-1 text-[11px] text-muted">
                            تعداد در هر بسته: <span className="font-bold text-fg">{product.piecesPerBundle ? formatNumber(product.piecesPerBundle) : '—'}</span>
                          </p>
                        </div>
                      </div>
                      {product.dimensions && (
                        <p className="mt-2 flex items-center gap-1.5 text-xs text-muted">
                          <Ruler className="size-3.5 text-primary" aria-hidden />
                          ابعاد: <span className="font-medium text-fg" dir="ltr">{product.dimensions}</span>
                        </p>
                      )}
                      <div className="mt-3 flex items-center justify-between gap-2 border-t border-line pt-3 text-xs text-muted">
                        <span>قیمت هر بسته</span>
                        <span className="text-sm font-bold text-fg">{perBundle ? formatRial(perBundle) : 'قیمت ثبت نشده'}</span>
                      </div>
                      <div className="mt-auto flex items-center justify-between gap-3 pt-3">
                        {product.orderable ? (
                          qty > 0 ? (
                            <>
                              <span className="text-[13px] text-muted">
                                جمع: <b className="text-fg">{formatRial(Math.round((product.bundleWeightKg ?? 0) * qty * (product.pricePerKg ?? 0)))}</b>
                              </span>
                              <QuantityStepper value={qty} label={`تعداد بسته ${product.name}`} onChange={(value) => setQuantities((q) => ({ ...q, [product.id]: value }))} />
                            </>
                          ) : (
                            <div className="flex w-full items-center gap-2">
                              {(buyer || can('products.list')) && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="shrink-0"
                                  onClick={(event) => {
                                    event.stopPropagation()
                                    setDetailProduct({ id: product.id, name: product.name })
                                  }}
                                >
                                  جزئیات
                                </Button>
                              )}
                              <Button
                                className="min-w-0 flex-1"
                                icon={<ShoppingCart className="size-4" />}
                                onClick={(event) => {
                                  event.stopPropagation()
                                  setQuantities((q) => ({ ...q, [product.id]: 1 }))
                                }}
                              >
                                افزودن به سبد خرید
                              </Button>
                            </div>
                          )
                        ) : (
                          <span className="text-[13px] text-muted">برای این کالا قیمت یا وزن بسته ثبت نشده و فعلاً قابل سفارش نیست.</span>
                        )}
                      </div>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}

          {productsQuery.data && productsQuery.data.total > 0 && visible.length > 0 && (
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
              <p className="text-[13px] text-muted">
                نمایش {formatNumber((productsQuery.data.page - 1) * productsQuery.data.pageSize + 1)} تا{' '}
                {formatNumber(Math.min(productsQuery.data.page * productsQuery.data.pageSize, productsQuery.data.total))} از {formatNumber(productsQuery.data.total)} کالا
              </p>
              {productsQuery.data.totalPages > 1 && (
                <div className="flex items-center gap-3">
                  <Button variant="secondary" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                    قبلی
                  </Button>
                  <span className="text-[13px] text-muted">
                    صفحه {formatNumber(page)} از {formatNumber(productsQuery.data.totalPages)}
                  </span>
                  <Button variant="secondary" disabled={page >= productsQuery.data.totalPages} onClick={() => setPage((p) => p + 1)}>
                    بعدی
                  </Button>
                </div>
              )}
            </div>
          )}

          {/* Mobile: keep the sticky cart above the bottom tab bar. */}
          <div className={cn('fixed inset-x-0 z-30 px-3 lg:hidden', buyer ? 'bottom-[calc(4.25rem+env(safe-area-inset-bottom))]' : 'bottom-3')}>
            <div className="mx-auto max-w-3xl rounded-2xl border border-line bg-surface/95 p-4 shadow-pop backdrop-blur-xl">{cartSummary}</div>
          </div>
        </>
      )}

      {step === 'review' && (
        <div className="space-y-4">
          {(cartPage || buyer) && (
            <>
              {pageHeaderEl &&
                !pageHeaderStuck &&
                createPortal(
                  <div className="absolute end-4 top-1/2 z-10 hidden -translate-y-1/2 lg:block sm:end-5">
                    <Button variant="secondary" icon={<ArrowRight className="size-4" />} onClick={() => setStep('items')}>
                      بازگشت و انتخاب کالاها
                    </Button>
                  </div>,
                  pageHeaderEl,
                )}
              {pageHeaderStuck &&
                createPortal(
                  <div className="pointer-events-none fixed inset-x-0 top-[4.5rem] z-20 hidden lg:block lg:ps-72">
                    <div className="mx-auto flex w-full max-w-[1500px] justify-end px-4 sm:px-6 lg:px-8">
                      <div className="pointer-events-auto">
                        <Button variant="secondary" icon={<ArrowRight className="size-4" />} onClick={() => setStep('items')}>
                          بازگشت و انتخاب کالاها
                        </Button>
                      </div>
                    </div>
                  </div>,
                  document.body,
                )}
              <div className={cn('fixed inset-x-0 z-30 px-3 lg:hidden', buyer ? 'bottom-[calc(4.25rem+env(safe-area-inset-bottom))]' : 'bottom-3')}>
                <div className="mx-auto max-w-3xl rounded-2xl border border-line bg-surface/95 p-4 shadow-pop backdrop-blur-xl">
                  <Button variant="secondary" size="lg" className="w-full" icon={<ArrowRight className="size-4" />} onClick={() => setStep('items')}>
                    بازگشت و انتخاب کالاها
                  </Button>
                </div>
              </div>
            </>
          )}
          <Card className="overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3 sm:px-5">
              <div>
                <h2 className="text-base font-bold text-fg">{editing ? 'پیش‌فاکتور جدید سفارش' : 'پیش‌فاکتور سفارش'}</h2>
                {selectedCustomer && <p className="text-[13px] text-muted">مشتری: {selectedCustomer.name}</p>}
              </div>
              {buyer && (
                <Button variant="secondary" size="sm" icon={<ArrowRight className="size-4" />} onClick={() => setStep('items')}>
                  بازگشت و انتخاب کالاها
                </Button>
              )}
            </div>
            <ul className="divide-y divide-line">
              {lines.map((line) => (
                <li key={line.product.id} className="flex items-start gap-3 px-4 py-3.5 sm:px-5">
                  <ProductThumb logoUrl={line.product.logoUrl} groupImageUrl={line.product.groupImageUrl} alt={line.product.name} className="size-14 rounded-xl sm:size-16" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-bold leading-6 text-fg">
                          <ProductLink productId={line.product.id} name={line.product.name} mode={mode} />
                        </p>
                        <p className="text-xs text-muted">{line.product.groupName}</p>
                      </div>
                      <div className="shrink-0 text-end">
                        <p className="text-sm font-extrabold text-fg">{formatRial(line.amount)}</p>
                        <p className="mt-0.5 max-w-44 text-[11px] leading-4 text-muted">{rialWords(line.amount)}</p>
                      </div>
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      <Badge tone="primary">{formatNumber(line.bundleCount)} بسته</Badge>
                      {line.product.piecesPerBundle ? <Badge tone="neutral">{formatNumber(line.product.piecesPerBundle)} عدد در بسته</Badge> : null}
                      <Badge tone="info">{formatKg(line.weight)}</Badge>
                      {kgToTonWords(line.weight) && <Badge tone="info">{kgToTonWords(line.weight)}</Badge>}
                      <Badge tone="neutral">هر کیلو {formatRial(line.product.pricePerKg)}</Badge>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
            <dl className="space-y-2 border-t border-line bg-surface-2 px-4 py-3 text-sm sm:px-5">
              <div className="flex items-start justify-between gap-3">
                <dt className="font-bold text-fg">جمع کالاها</dt>
                <dd className="text-end">
                  <p className="font-extrabold text-fg">{formatRial(subtotal)}</p>
                  <p className="mt-0.5 text-[11px] font-normal leading-4 text-muted">{rialWords(subtotal)}</p>
                </dd>
              </div>
              <div className="flex items-start justify-between gap-3">
                <dt className="text-muted">مالیات ({formatNumber(vatPercent)}٪)</dt>
                <dd className="text-end">
                  <p className="text-fg">{formatRial(vat)}</p>
                  <p className="mt-0.5 text-[11px] leading-4 text-muted">{rialWords(vat)}</p>
                </dd>
              </div>
              <div className="flex items-start justify-between gap-3 border-t border-line pt-2 text-base font-extrabold text-fg">
                <dt>مبلغ قابل پرداخت (تقریبی)</dt>
                <dd className="text-end">
                  <p>{formatRial(payable)}</p>
                  <p className="mt-0.5 text-[11px] font-medium leading-4 text-muted">{rialWords(payable)}</p>
                </dd>
              </div>
            </dl>
          </Card>

          <p className="rounded-xl bg-info-soft px-4 py-3 text-[13px] leading-7 text-info-fg">
            وزن‌ها تقریبی است. پس از بارگیری و توزین در باسکول، مبلغ نهایی بر اساس وزن واقعی محاسبه می‌شود؛ در صورت سنگین‌تر بودن بار، مابه‌التفاوت را پرداخت می‌کنید و در صورت سبک‌تر بودن، به حساب شما بستانکار می‌شود.
          </p>

          {editing && (
            <p className="rounded-xl bg-warning-soft px-4 py-3 text-[13px] leading-7 text-warning-fg">
              با ذخیره تغییرات، پیش‌فاکتور با قیمت‌های روز دوباره صادر می‌شود و مهلت اعتبار قیمت از نو شروع می‌شود.
            </p>
          )}

          <Textarea label="توضیحات (اختیاری)" rows={2} maxLength={500} value={note} onChange={(event) => setNote(event.target.value)} />

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-center">
            {!(buyer) && (
              <Button variant="secondary" size="lg" onClick={() => setStep('items')} disabled={create.isPending}>
                بازگشت و ویرایش
              </Button>
            )}
            <Button size="lg" loading={create.isPending} icon={<Check className="size-4" />} onClick={() => create.mutate()}>
              {editing ? 'ذخیره تغییرات' : 'ثبت سفارش'}
            </Button>
          </div>
        </div>
      )}

      {detailProduct && (
        <ProductDetailModal
          open
          onClose={() => setDetailProduct(null)}
          productId={detailProduct.id}
          name={detailProduct.name}
          mode={mode}
        />
      )}
    </div>
  )
}
