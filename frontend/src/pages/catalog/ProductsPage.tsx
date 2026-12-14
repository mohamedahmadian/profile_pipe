import { useEffect, useMemo, useRef, useState } from 'react'
import { Controller, useWatch, type UseFormReturn } from 'react-hook-form'
import { z } from 'zod'
import { Package } from 'lucide-react'
import { productsApi } from '@/api/services'
import { ProductGalleryField, ProductLogoField, fromStored, uploadPicked, type PickedImage } from '@/components/catalog/ProductImagesField'
import { ProductThumb } from '@/components/catalog/ProductThumb'
import { CrudFormModal } from '@/components/crud/CrudFormModal'
import { CrudPage } from '@/components/crud/CrudPage'
import type { Column } from '@/components/table/DataTable'
import { Input } from '@/components/ui/Field'
import { NumberField } from '@/components/ui/MoneyInput'
import { SearchableSelect, SearchableSelectField, toOptions } from '@/components/ui/SearchableSelect'
import { useAuth } from '@/context/AuthContext'
import { queryKeys, useProductGroups } from '@/hooks/queries'
import { formatKg, formatRial, toLatinDigits } from '@/lib/format'
import { optionalNumber, optionalText, requiredSelect, requiredText, toOptionalNumber } from '@/lib/validation'
import type { ProductGroupRecord, ProductRecord } from '@/types'
import { ActiveSwitchRow, StatusBadge } from '../base/shared'
import { PriceSourceBadge } from './PriceSourceBadge'

const schema = z.object({
  name: requiredText('نام کالا', 150),
  groupId: requiredSelect('گروه کالا را انتخاب کنید'),
  code: optionalText(40),
  dimensions: optionalText(40),
  thicknessMm: optionalNumber('ضخامت', { max: 1000, decimals: 2 }),
  lengthM: optionalNumber('طول شاخه', { max: 1000, decimals: 2 }),
  pieceWeightKg: optionalNumber('وزن شاخه', { max: 100000, decimals: 3 }),
  piecesPerBundle: optionalNumber('تعداد شاخه در بسته', { max: 100000, int: true }),
  bundleWeightKg: optionalNumber('وزن تقریبی هر بسته', { max: 100000, decimals: 3 }),
  logo: z.custom<PickedImage | null>(() => true),
  images: z.custom<PickedImage[]>(() => true),
  isActive: z.boolean(),
})
type FormValues = z.infer<typeof schema>

const columns: Column<ProductRecord>[] = [
  { key: 'name', header: 'نام کالا', primary: true, value: (p) => p.name, cell: (p) => (
      <span className="flex items-center gap-3">
        <ProductThumb logoUrl={p.logoUrl} groupImageUrl={p.groupImageUrl} />
        <span className="font-bold text-fg">{p.name}</span>
      </span>
    ),
  },
  { key: 'groupName', header: 'گروه', value: (p) => p.groupName },
  { key: 'code', header: 'کد', value: (p) => p.code, cell: (p) => (p.code ? <span dir="ltr">{p.code}</span> : <span className="text-muted">—</span>) },
  { key: 'pieceWeightKg', header: 'وزن شاخه', value: (p) => p.pieceWeightKg, cell: (p) => formatKg(p.pieceWeightKg) },
  { key: 'bundleWeightKg', header: 'وزن تقریبی بسته', value: (p) => p.bundleWeightKg, cell: (p) => formatKg(p.bundleWeightKg) },
  {
    key: 'pricePerKg',
    header: 'قیمت هر کیلو',
    sortable: false,
    value: (p) => (p.pricePerKg === null ? 'بدون قیمت' : formatRial(p.pricePerKg)),
    cell: (p) =>
      p.pricePerKg === null ? (
        <PriceSourceBadge source={null} />
      ) : (
        <span className="font-medium">{formatRial(p.pricePerKg)}</span>
      ),
  },
  { key: 'isActive', header: 'وضعیت', value: (p) => (p.isActive ? 'فعال' : 'غیرفعال'), cell: (p) => <StatusBadge active={p.isActive} /> },
]

const clean = (text: string) => toLatinDigits(text).replace(/\s+/g, ' ').trim()

/** "2" / "۱٫۵" -> "2" / "1.5"; `null` while the text isn't a number yet. */
const plainNumber = (text: string) => {
  const n = toOptionalNumber(text)
  return n !== null && Number.isFinite(n) ? String(n) : null
}

/** "قوطی 40×60 2 میل 6 متری": built from the group and the optional specs. */
function buildProductName(groupName: string, v: Pick<FormValues, 'dimensions' | 'thicknessMm' | 'lengthM'>) {
  const parts = [groupName]
  if (v.dimensions.trim()) parts.push(clean(v.dimensions))
  const thickness = plainNumber(v.thicknessMm)
  if (thickness) parts.push(`${thickness} میل`)
  const length = plainNumber(v.lengthM)
  if (length) parts.push(`${length} متری`)
  return parts.join(' ').trim()
}

interface FieldsProps {
  form: UseFormReturn<FormValues>
  groups: ProductGroupRecord[] | undefined
  isEdit: boolean
}

function ProductFields({ form, groups, isEdit }: FieldsProps) {
  const { register, control, setValue, formState: { errors } } = form
  const groupOptions = useMemo(() => toOptions(groups), [groups])
  // The name follows the specs until the user types their own; editing an existing product never overwrites it.
  const nameTouched = useRef(isEdit)
  const [groupId, dimensions, thicknessMm, lengthM] = useWatch({ control, name: ['groupId', 'dimensions', 'thicknessMm', 'lengthM'] })

  useEffect(() => {
    if (nameTouched.current) return
    const groupName = groups?.find((g) => g.id === groupId)?.name ?? ''
    setValue('name', buildProductName(groupName, { dimensions, thicknessMm, lengthM }), { shouldValidate: false })
  }, [groupId, dimensions, thicknessMm, lengthM, groups, setValue])

  const nameField = register('name')

  return (
    <>
      <SearchableSelectField control={control} name="groupId" label="گروه کالا" required options={groupOptions} searchPlaceholder="جستجوی گروه..." />
      <div className="grid gap-4 sm:grid-cols-2">
        <Input label="ابعاد" placeholder="مثلاً 40×60" dir="ltr" className="text-start" error={errors.dimensions?.message} {...register('dimensions')} />
        <NumberField control={control} name="thicknessMm" label="ضخامت" decimals={2} unit="میل" placeholder="مثلاً ۲" error={errors.thicknessMm?.message} />
        <NumberField control={control} name="lengthM" label="طول شاخه" decimals={2} unit="متر" placeholder="مثلاً ۶" error={errors.lengthM?.message} />
        <NumberField control={control} name="pieceWeightKg" label="وزن شاخه" decimals={3} unit="کیلوگرم" error={errors.pieceWeightKg?.message} />
        <NumberField control={control} name="piecesPerBundle" label="تعداد شاخه در هر بسته" error={errors.piecesPerBundle?.message} />
        <NumberField
          control={control}
          name="bundleWeightKg"
          label="وزن تقریبی هر بسته"
          decimals={3}
          unit="کیلوگرم"
          hint="برای محاسبه وزن تقریبی سفارش استفاده می‌شود"
          error={errors.bundleWeightKg?.message}
        />
        <Input label="کد محصول" dir="ltr" className="text-start" error={errors.code?.message} {...register('code')} />
      </div>
      <Input
        label="نام کالا"
        required
        hint="نام به‌صورت خودکار از مشخصات ساخته می‌شود؛ در صورت نیاز می‌توانید آن را ویرایش کنید"
        error={errors.name?.message}
        {...nameField}
        onChange={(event) => {
          // Clearing the field gives control back to the automatic name.
          nameTouched.current = event.target.value.trim() !== ''
          void nameField.onChange(event)
        }}
      />
      <Controller control={control} name="logo" render={({ field }) => <ProductLogoField value={field.value} onChange={field.onChange} />} />
      <Controller control={control} name="images" render={({ field }) => <ProductGalleryField value={field.value} onChange={field.onChange} />} />
      <ActiveSwitchRow control={control} name="isActive" />
    </>
  )
}

function ProductForm(props: { open: boolean; record: ProductRecord | null; onClose: () => void; defaultGroupId: string }) {
  const { defaultGroupId, ...modalProps } = props
  const { data: groups } = useProductGroups(props.open)

  return (
    <CrudFormModal<FormValues, ProductRecord>
      {...modalProps}
      entity="کالا"
      size="lg"
      className="space-y-4"
      schema={schema}
      getValues={(p) => ({
        name: p?.name ?? '',
        groupId: p?.groupId ?? defaultGroupId,
        code: p?.code ?? '',
        dimensions: p?.dimensions ?? '',
        thicknessMm: p?.thicknessMm?.toString() ?? '',
        lengthM: p?.lengthM?.toString() ?? '',
        pieceWeightKg: p?.pieceWeightKg?.toString() ?? '',
        piecesPerBundle: p?.piecesPerBundle?.toString() ?? '',
        bundleWeightKg: p?.bundleWeightKg?.toString() ?? '',
        logo: p?.logoFileId && p.logoUrl ? fromStored({ id: p.logoFileId, url: p.logoUrl }) : null,
        images: p?.images.map(fromStored) ?? [],
        isActive: p?.isActive ?? true,
      })}
      resetDeps={[defaultGroupId]}
      save={async (v, p) => {
        // New pictures are uploaded now; stored ones keep their file id.
        const [logoFileId = null] = v.logo ? await uploadPicked([v.logo]) : []
        const imageFileIds = await uploadPicked(v.images)
        const body = {
          name: v.name,
          groupId: v.groupId,
          code: v.code || null,
          dimensions: v.dimensions || null,
          thicknessMm: toOptionalNumber(v.thicknessMm),
          lengthM: toOptionalNumber(v.lengthM),
          pieceWeightKg: toOptionalNumber(v.pieceWeightKg),
          piecesPerBundle: toOptionalNumber(v.piecesPerBundle),
          bundleWeightKg: toOptionalNumber(v.bundleWeightKg),
          logoFileId,
          imageFileIds,
          isActive: v.isActive,
        }
        return p ? productsApi.update(p.id, body) : productsApi.create(body)
      }}
      invalidate={[queryKeys.products, queryKeys.prices, queryKeys.productGroups]}
    >
      {(form) => <ProductFields form={form} groups={groups} isEdit={props.record !== null} />}
    </CrudFormModal>
  )
}

export default function ProductsPage() {
  const { can } = useAuth()
  const { data: groups } = useProductGroups(can('product-groups.list'))
  const [groupFilter, setGroupFilter] = useState('')
  const groupOptions = useMemo(() => toOptions(groups), [groups])

  return (
    <CrudPage<ProductRecord>
      icon={Package}
      title="کالاها"
      description="تعریف کالاها با مشخصات (ابعاد، ضخامت، طول و وزن شاخه، وزن بسته) و مشاهده آخرین قیمت هر کالا"
      entity="کالا"
      permission="products"
      columns={columns}
      queryKey={queryKeys.products}
      fetcher={(params) => productsApi.page({ ...params, groupId: groupFilter || undefined })}
      filters={{ groupFilter }}
      remove={productsApi.remove}
      invalidateOnRemove={[queryKeys.productGroups, queryKeys.prices]}
      emptyTitle="کالایی یافت نشد"
      emptyDescription="کالای جدید اضافه کنید یا فیلتر گروه را تغییر دهید."
      activeFilterCount={groupFilter ? 1 : 0}
      onClearFilters={() => setGroupFilter('')}
      filterPanel={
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
      renderForm={(props) => <ProductForm {...props} defaultGroupId={groupFilter} />}
    />
  )
}
