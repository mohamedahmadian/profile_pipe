import { useMemo, useState } from 'react'
import { useForm, useWatch, type Resolver } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { z } from 'zod'
import { LineChart, Tag, TrendingUp, Undo2 } from 'lucide-react'
import { getErrorMessage } from '@/api/client'
import { pricesApi } from '@/api/services'
import { PriceHistoryModal } from '@/components/catalog/PriceHistoryModal'
import { DataTable, type Column } from '@/components/table/DataTable'
import { Button } from '@/components/ui/Button'
import { DateTimeCell } from '@/components/ui/DateTimeCell'
import { formatJalaliDateTime } from '@/lib/date'
import { ErrorState } from '@/components/ui/ErrorState'
import { SearchableSelect, SearchableSelectField, type SelectOption } from '@/components/ui/SearchableSelect'
import { IconButton } from '@/components/ui/IconButton'
import { Modal } from '@/components/ui/Modal'
import { MoneyField } from '@/components/ui/MoneyInput'
import { PageHeader } from '@/components/ui/PageHeader'
import { useAuth } from '@/context/AuthContext'
import { queryKeys, useProductGroups } from '@/hooks/queries'
import { usePagedTable } from '@/hooks/useServerTable'
import { formatKg, formatRial, parseAmount } from '@/lib/format'
import { priceRule } from '@/lib/validation'
import type { ProductRecord } from '@/types'
import { PriceSourceBadge } from './PriceSourceBadge'

const productSchema = z.object({ price: priceRule })
const groupSchema = z.object({ groupId: z.string().min(1, 'گروه کالا را انتخاب کنید'), price: priceRule })
type FormValues = { groupId: string; price: string }

type Target = { kind: 'product'; product: ProductRecord } | { kind: 'group' } | null

/** What one bundle costs at the typed price ("هر بسته حدود ... ریال"), when the weight of a bundle is known. */
function bundlePreview(price: string, bundleWeightKg: number | null) {
  const perKg = parseAmount(price)
  if (!bundleWeightKg || !Number.isFinite(perKg) || perKg <= 0) return undefined
  return `قیمت تقریبی هر بسته (${formatKg(bundleWeightKg)}): ${formatRial(Math.round(perKg * bundleWeightKg))}`
}

function PriceForm({
  formId,
  product,
  groupOptions,
  onSubmit,
}: {
  formId: string
  product: ProductRecord | null
  groupOptions: SelectOption[]
  onSubmit: (values: FormValues) => void
}) {
  // Mounted only while the dialog is open, so every opening starts from the product's current price.
  const { control, handleSubmit, formState: { errors } } = useForm<FormValues>({
    resolver: zodResolver(product ? productSchema : groupSchema) as unknown as Resolver<FormValues>,
    defaultValues: { groupId: '', price: product?.pricePerKg ? String(product.pricePerKg) : '' },
  })
  const price = useWatch({ control, name: 'price' })

  return (
    <form id={formId} noValidate onSubmit={handleSubmit(onSubmit)} className="space-y-4">
      {!product && (
        <SearchableSelectField control={control} name="groupId" label="گروه کالا" required options={groupOptions} searchPlaceholder="جستجوی گروه..." />
      )}
      <MoneyField
        control={control}
        name="price"
        label="قیمت هر کیلوگرم"
        required
        placeholder="مثلاً 1,672,728"
        hint={bundlePreview(price, product?.bundleWeightKg ?? null) ?? 'قیمت از لحظه ثبت برای سفارش‌های جدید معتبر است'}
        error={errors.price?.message}
      />
    </form>
  )
}

function PriceModal({ target, open, groupOptions, onClose }: { target: Target; open: boolean; groupOptions: SelectOption[]; onClose: () => void }) {
  const queryClient = useQueryClient()
  const product = target?.kind === 'product' ? target.product : null

  const mutation = useMutation({
    mutationFn: (values: { price: number | null; groupId: string }) =>
      product
        ? pricesApi.setProductPrice({ productId: product.id, pricePerKg: values.price })
        : pricesApi.setGroupPrice({ groupId: values.groupId, pricePerKg: values.price as number }),
    onSuccess: (_, values) => {
      toast.success(product && values.price === null ? 'قیمت اختصاصی حذف شد و قیمت گروه اعمال می‌شود' : 'قیمت با موفقیت ثبت شد')
      void queryClient.invalidateQueries({ queryKey: queryKeys.prices })
      void queryClient.invalidateQueries({ queryKey: queryKeys.products })
      onClose()
    },
    onError: (error) => toast.error(getErrorMessage(error)),
  })

  const formId = 'price-form'

  return (
    <Modal
      open={open}
      onClose={onClose}
      dismissible={!mutation.isPending}
      title={product ? `قیمت «${product.name}»` : 'قیمت‌گذاری گروهی'}
      description={
        product
          ? `گروه: ${product.groupName} · قیمت فعلی: ${product.pricePerKg ? formatRial(product.pricePerKg) : 'ثبت نشده'}`
          : 'قیمت ثبت‌شده برای همه کالاهای گروه که قیمت اختصاصی ندارند اعمال می‌شود'
      }
      footer={
        <>
          {product?.priceSource === 'PRODUCT' && (
            <Button
              variant="ghost"
              className="sm:me-auto"
              icon={<Undo2 className="size-4" />}
              disabled={mutation.isPending}
              onClick={() => mutation.mutate({ price: null, groupId: '' })}
            >
              بازگشت به قیمت گروه
            </Button>
          )}
          <Button variant="secondary" onClick={onClose} disabled={mutation.isPending}>
            انصراف
          </Button>
          <Button type="submit" form={formId} loading={mutation.isPending}>
            ثبت قیمت
          </Button>
        </>
      }
    >
      <PriceForm
        formId={formId}
        product={product}
        groupOptions={groupOptions}
        onSubmit={(v) => mutation.mutate({ price: parseAmount(v.price), groupId: v.groupId })}
      />
    </Modal>
  )
}

export default function PricingPage() {
  const { can } = useAuth()
  const canSet = can('prices.create')
  const { data: groups } = useProductGroups()
  const groupOptions = useMemo<SelectOption[]>(
    () => groups?.filter((g) => g.isActive).map((g) => ({ value: g.id, label: g.name, hint: `${g.productCount.toLocaleString('fa-IR')} کالا` })) ?? [],
    [groups],
  )
  const [groupFilter, setGroupFilter] = useState('')
  const [target, setTarget] = useState<Target>(null)
  const [modalOpen, setModalOpen] = useState(false)
  const [historyProduct, setHistoryProduct] = useState<{ id: string; name: string } | null>(null)
  const openFor = (next: Target) => {
    setTarget(next)
    setModalOpen(true)
  }

  const {
    query: { isLoading, isError, error, refetch },
    rows,
    server,
  } = usePagedTable<ProductRecord>({
    queryKey: queryKeys.prices,
    fetcher: (params) => pricesApi.page({ ...params, groupId: groupFilter || undefined }),
    filters: { groupFilter },
  })

  const columns = useMemo<Column<ProductRecord>[]>(
    () => [
      { key: 'name', header: 'کالا', primary: true, value: (p) => p.name, cell: (p) => <span className="font-bold text-fg">{p.name}</span> },
      { key: 'groupName', header: 'گروه', value: (p) => p.groupName },
      { key: 'bundleWeightKg', header: 'وزن تقریبی بسته', value: (p) => p.bundleWeightKg, cell: (p) => formatKg(p.bundleWeightKg) },
      {
        key: 'pricePerKg',
        header: 'قیمت هر کیلو',
        sortable: false,
        value: (p) => (p.pricePerKg === null ? 'بدون قیمت' : formatRial(p.pricePerKg)),
        cell: (p) =>
          p.pricePerKg === null ? <span className="text-muted">—</span> : <span className="font-bold text-fg">{formatRial(p.pricePerKg)}</span>,
      },
      { key: 'priceSource', header: 'نوع قیمت', sortable: false, value: (p) => p.priceSource ?? 'بدون قیمت', cell: (p) => <PriceSourceBadge source={p.priceSource} /> },
      {
        key: 'priceEffectiveAt',
        header: 'آخرین تغییر',
        sortable: false,
        value: (p) => (p.priceEffectiveAt ? formatJalaliDateTime(p.priceEffectiveAt) : ''),
        cell: (p) => <DateTimeCell value={p.priceEffectiveAt} />,
      },
    ],
    [],
  )

  return (
    <>
      <PageHeader
        icon={Tag}
        title="قیمت‌گذاری روزانه"
        description="قیمت هر کیلوگرم را برای هر کالا یا برای کل گروه ثبت کنید؛ تاریخچه همه قیمت‌ها نگهداری می‌شود"
        actions={
          canSet && (
            <Button icon={<TrendingUp className="size-4" />} onClick={() => openFor({ kind: 'group' })}>
              قیمت‌گذاری گروهی
            </Button>
          )
        }
      />

      {isError ? (
        <div className="rounded-2xl border border-line bg-surface shadow-card">
          <ErrorState error={error} onRetry={() => void refetch()} />
        </div>
      ) : (
        <DataTable
          title="قیمت کالاها"
          columns={columns}
          data={rows}
          server={server}
          loading={isLoading}
          rowKey={(row) => row.id}
          searchPlaceholder="جستجو در کالاها..."
          emptyIcon={Tag}
          emptyTitle="کالای فعالی یافت نشد"
          emptyDescription="ابتدا گروه و کالاها را در بخش «کالاها» تعریف کنید."
          onRowClick={canSet ? (row) => openFor({ kind: 'product', product: row }) : undefined}
          activeFilterCount={groupFilter ? 1 : 0}
          onClearFilters={() => setGroupFilter('')}
          filters={
            groups && (
              <SearchableSelect
                label="گروه کالا"
                size="compact"
                options={groupOptions}
                value={groupFilter}
                onChange={setGroupFilter}
                allLabel="همه گروه‌ها"
                searchPlaceholder="جستجوی گروه..."
              />
            )
          }
          rowActions={(row) => (
            <>
              <IconButton label="تاریخچه قیمت" onClick={() => setHistoryProduct({ id: row.id, name: row.name })}>
                <LineChart className="size-[18px]" />
              </IconButton>
              {canSet && (
                <IconButton label="ثبت قیمت" onClick={() => openFor({ kind: 'product', product: row })}>
                  <Tag className="size-[18px]" />
                </IconButton>
              )}
            </>
          )}
        />
      )}

      <PriceHistoryModal open={Boolean(historyProduct)} onClose={() => setHistoryProduct(null)} product={historyProduct} mode="staff" />

      <PriceModal target={target} open={modalOpen} groupOptions={groupOptions} onClose={() => setModalOpen(false)} />
    </>
  )
}
