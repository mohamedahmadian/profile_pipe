import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { ArrowRight, Check, Minus, PackageSearch, Plus, Ruler, Search, ShoppingCart, UserPlus } from 'lucide-react'
import { getErrorMessage } from '@/api/client'
import { customersApi, ordersApi, portalApi, portalOrdersApi, productsApi, salesApi } from '@/api/services'
import { ProductThumb } from '@/components/catalog/ProductThumb'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { EmptyState, Skeleton } from '@/components/ui/Feedback'
import { Input, Textarea } from '@/components/ui/Field'
import { SearchableSelect } from '@/components/ui/SearchableSelect'
import { useAuth } from '@/context/AuthContext'
import { queryKeys } from '@/hooks/queries'
import { formatKg, formatNumber, formatRial, toLatinDigits } from '@/lib/format'
import { cn } from '@/lib/utils'
import { CustomerForm } from '@/pages/customers/CustomerForm'
import type { CustomerRecord, OrderDetail } from '@/types'
import { ORDER_KEYS } from './keys'
import { ProductLink } from './ProductDetail'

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
}

type Step = 'customer' | 'items' | 'review'

export function OrderWizard({ mode, onCreated, onCancel, initialProductId, order }: Props) {
  const buyer = mode === 'buyer'
  const editing = Boolean(order)
  const queryClient = useQueryClient()
  const { can } = useAuth()
  const [newCustomerOpen, setNewCustomerOpen] = useState(false)
  /** Customer created inside the wizard (kept until the customers list refetches). */
  const [createdCustomer, setCreatedCustomer] = useState<CustomerRecord | null>(null)
  const [step, setStep] = useState<Step>(buyer ? 'items' : 'customer')
  const [customerId, setCustomerId] = useState('')
  const [quantities, setQuantities] = useState<Record<string, number>>(() =>
    order
      ? Object.fromEntries(order.items.map((i) => [i.productId, i.bundleCount]))
      : initialProductId
        ? { [initialProductId]: 1 }
        : {},
  )
  const [search, setSearch] = useState('')
  const [group, setGroup] = useState('')
  const [note, setNote] = useState(order?.buyerNote ?? '')

  const { data: info } = useQuery({ queryKey: queryKeys.salesInfo, queryFn: salesApi.info })
  const { data: customers } = useQuery({ queryKey: queryKeys.customers, queryFn: customersApi.list, enabled: !buyer })
  const productsQuery = useQuery({
    queryKey: [...queryKeys.products, 'wizard', mode],
    queryFn: async (): Promise<WizardProduct[]> => {
      if (buyer) return portalApi.products()
      const products = await productsApi.list()
      return products
        .filter((p) => p.isActive)
        .map((p) => ({
          id: p.id,
          name: p.name,
          groupName: p.groupName,
          pricePerKg: p.pricePerKg,
          bundleWeightKg: p.bundleWeightKg,
          piecesPerBundle: p.piecesPerBundle,
          dimensions: p.dimensions,
          logoUrl: p.logoUrl,
          groupImageUrl: p.groupImageUrl,
          orderable: Boolean(p.pricePerKg && p.bundleWeightKg),
        }))
    },
  })

  const products = productsQuery.data
  const groups = useMemo(() => [...new Set((products ?? []).map((p) => p.groupName))], [products])
  const visible = useMemo(() => {
    const term = toLatinDigits(search).trim().toLowerCase().replace(/\s+/g, '')
    return (products ?? []).filter(
      (p) => (!group || p.groupName === group) && (!term || toLatinDigits(p.name).toLowerCase().replace(/\s+/g, '').includes(term)),
    )
  }, [products, group, search])

  const lines = useMemo(
    () =>
      (products ?? [])
        .filter((p) => (quantities[p.id] ?? 0) > 0 && p.orderable)
        .map((p) => {
          const bundleCount = quantities[p.id]
          const weight = round3((p.bundleWeightKg ?? 0) * bundleCount)
          return { product: p, bundleCount, weight, amount: Math.round(weight * (p.pricePerKg ?? 0)) }
        }),
    [products, quantities],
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

  return (
    <div className="pb-52">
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
          <div className="mb-4 space-y-3">
            <Input
              aria-label="جستجوی کالا"
              placeholder="جستجوی کالا (مثلاً قوطی 40×60)"
              startIcon={<Search className="size-4" />}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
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
                            if ((event.target as HTMLElement).closest('[role="group"]')) return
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
                          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-primary px-2.5 py-1 text-xs font-bold text-primary-fg">
                            <Check className="size-3.5" strokeWidth={3} aria-hidden />
                            {formatNumber(qty)} بسته
                          </span>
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
                          <>
                            <span className="text-[13px] text-muted">
                              {qty > 0 ? (
                                <>
                                  جمع: <b className="text-fg">{formatRial(Math.round((product.bundleWeightKg ?? 0) * qty * (product.pricePerKg ?? 0)))}</b>
                                </>
                              ) : (
                                'تعداد بسته'
                              )}
                            </span>
                            <QuantityStepper value={qty} label={`تعداد بسته ${product.name}`} onChange={(value) => setQuantities((q) => ({ ...q, [product.id]: value }))} />
                          </>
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

          {/* Sticky summary */}
          <div className={cn('fixed inset-x-0 z-30 px-3', buyer ? 'bottom-[calc(4.25rem+env(safe-area-inset-bottom))] lg:bottom-3' : 'bottom-3')}>
            <div className="mx-auto max-w-3xl rounded-2xl border border-line bg-surface/95 p-3 shadow-pop backdrop-blur-xl lg:ms-auto lg:me-8 lg:max-w-xl">
              <div className="flex items-center gap-2">
                <span className={cn('flex size-8 shrink-0 items-center justify-center rounded-lg', lines.length ? 'bg-primary text-primary-fg' : 'bg-surface-2 text-muted')}>
                  <ShoppingCart className="size-4" aria-hidden />
                </span>
                <h2 className="text-sm font-bold text-fg">سبد خرید</h2>
                {lines.length > 0 && <span className="rounded-full bg-primary-soft px-2 py-0.5 text-[11px] font-bold text-primary">{formatNumber(lines.length)} کالا</span>}
              </div>
              {lines.length === 0 ? (
                <p className="mt-2 rounded-xl bg-surface-2 px-3 py-2.5 text-center text-[13px] text-muted">سبد خرید خالی است؛ روی کالاها بزنید تا به سبد اضافه شوند.</p>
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
                <Button size="lg" className="max-sm:w-full sm:min-w-52" disabled={lines.length === 0} icon={<ShoppingCart className="size-4" />} onClick={() => setStep('review')}>
                  مرور پیش‌فاکتور
                </Button>
              </div>
            </div>
          </div>
        </>
      )}

      {step === 'review' && (
        <div className="space-y-4">
          <Card className="overflow-hidden">
            <div className="border-b border-line px-4 py-3.5 sm:px-5">
              <h2 className="text-base font-bold text-fg">{editing ? 'پیش‌فاکتور جدید سفارش' : 'پیش‌فاکتور سفارش'}</h2>
              {selectedCustomer && <p className="text-[13px] text-muted">مشتری: {selectedCustomer.name}</p>}
            </div>
            <ul className="divide-y divide-line">
              {lines.map((line) => (
                <li key={line.product.id} className="flex items-center gap-3 px-4 py-3.5 sm:px-5">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold leading-6 text-fg">
                      <ProductLink productId={line.product.id} name={line.product.name} mode={mode} />
                    </p>
                    <p className="text-xs text-muted">{line.product.groupName}</p>
                    <ul className="mt-2 flex flex-wrap gap-1.5 text-xs">
                      <li className="rounded-lg bg-primary-soft px-2 py-1 font-bold text-primary">{formatNumber(line.bundleCount)} بسته</li>
                      <li className="rounded-lg bg-surface-2 px-2 py-1 text-muted">
                        تعداد در هر بسته: <span className="font-medium text-fg">{line.product.piecesPerBundle ? formatNumber(line.product.piecesPerBundle) : '—'}</span>
                      </li>
                      <li className="rounded-lg bg-surface-2 px-2 py-1 text-muted">
                        وزن: <span className="font-medium text-fg">≈ {formatKg(line.weight)}</span>
                      </li>
                      <li className="rounded-lg bg-surface-2 px-2 py-1 text-muted">
                        هر کیلو: <span className="font-medium text-fg">{formatRial(line.product.pricePerKg)}</span>
                      </li>
                    </ul>
                    <p className="mt-2 flex items-center justify-between gap-2 border-t border-dashed border-line pt-2 text-xs text-muted">
                      مبلغ ردیف
                      <span className="text-sm font-extrabold text-fg">{formatRial(line.amount)}</span>
                    </p>
                  </div>
                  <ProductThumb logoUrl={line.product.logoUrl} groupImageUrl={line.product.groupImageUrl} alt={line.product.name} className="size-16 rounded-xl sm:size-20" />
                </li>
              ))}
            </ul>
            <dl className="space-y-1 border-t border-line bg-surface-2 px-4 py-3.5 text-sm sm:px-5">
              <div className="flex justify-between">
                <dt className="font-bold text-fg">جمع کالاها</dt>
                <dd className="font-extrabold text-fg">{formatRial(subtotal)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted">مالیات ({formatNumber(vatPercent)}٪)</dt>
                <dd className="text-fg">{formatRial(vat)}</dd>
              </div>
              <div className="flex justify-between border-t border-line pt-2 text-base font-extrabold text-fg">
                <dt>مبلغ قابل پرداخت (تقریبی)</dt>
                <dd>{formatRial(payable)}</dd>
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
            <Button variant="secondary" size="lg" onClick={() => setStep('items')} disabled={create.isPending}>
              بازگشت و ویرایش
            </Button>
            <Button size="lg" loading={create.isPending} icon={<Check className="size-4" />} onClick={() => create.mutate()}>
              {editing ? 'ذخیره تغییرات' : 'ثبت سفارش'}
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
