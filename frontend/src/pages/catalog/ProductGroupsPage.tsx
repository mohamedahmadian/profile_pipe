import { Controller } from 'react-hook-form'
import { z } from 'zod'
import { Layers } from 'lucide-react'
import { productGroupsApi } from '@/api/services'
import { ProductLogoField, fromStored, uploadPicked, type PickedImage } from '@/components/catalog/ProductImagesField'
import { ProductThumb } from '@/components/catalog/ProductThumb'
import { CrudFormModal } from '@/components/crud/CrudFormModal'
import { CrudPage } from '@/components/crud/CrudPage'
import type { Column } from '@/components/table/DataTable'
import { Badge } from '@/components/ui/Feedback'
import { Input } from '@/components/ui/Field'
import { queryKeys } from '@/hooks/queries'
import { requiredText } from '@/lib/validation'
import type { ProductGroupRecord } from '@/types'
import { ActiveSwitchRow, StatusBadge } from '../base/shared'

const schema = z.object({
  name: requiredText('نام گروه کالا', 80),
  image: z.custom<PickedImage | null>(() => true),
  isActive: z.boolean(),
})
type FormValues = z.infer<typeof schema>

const columns: Column<ProductGroupRecord>[] = [
  {
    key: 'name',
    header: 'نام گروه',
    primary: true,
    value: (g) => g.name,
    cell: (g) => (
      <span className="flex items-center gap-3">
        <ProductThumb kind="group" logoUrl={g.imageUrl} />
        <span className="font-bold text-fg">{g.name}</span>
      </span>
    ),
  },
  { key: 'productCount', header: 'تعداد کالا', value: (g) => g.productCount, cell: (g) => <Badge tone="primary">{g.productCount.toLocaleString('fa-IR')}</Badge> },
  { key: 'isActive', header: 'وضعیت', value: (g) => (g.isActive ? 'فعال' : 'غیرفعال'), cell: (g) => <StatusBadge active={g.isActive} /> },
]

function ProductGroupForm(props: { open: boolean; record: ProductGroupRecord | null; onClose: () => void }) {
  return (
    <CrudFormModal<FormValues, ProductGroupRecord>
      {...props}
      entity="گروه کالا"
      schema={schema}
      getValues={(g) => ({
        name: g?.name ?? '',
        image: g?.imageFileId && g.imageUrl ? fromStored({ id: g.imageFileId, url: g.imageUrl }) : null,
        isActive: g?.isActive ?? true,
      })}
      save={async (v, g) => {
        // A newly chosen picture is uploaded now; a stored one keeps its file id.
        const [imageFileId = null] = v.image ? await uploadPicked([v.image]) : []
        const body = { name: v.name, imageFileId, isActive: v.isActive }
        return g ? productGroupsApi.update(g.id, body) : productGroupsApi.create(body)
      }}
      invalidate={[queryKeys.productGroups, queryKeys.products, queryKeys.prices]}
    >
      {({ register, control, formState: { errors } }) => (
        <>
          <Input label="نام گروه کالا" required placeholder="مثلاً قوطی، پروفیل، نبشی" error={errors.name?.message} {...register('name')} />
          <Controller
            control={control}
            name="image"
            render={({ field }) => (
              <ProductLogoField
                value={field.value}
                onChange={field.onChange}
                label="تصویر گروه"
                hint="برای کالاهایی که تصویر اصلی ندارند، تصویر این گروه نمایش داده می‌شود"
              />
            )}
          />
          <ActiveSwitchRow control={control} name="isActive" />
        </>
      )}
    </CrudFormModal>
  )
}

export default function ProductGroupsPage() {
  return (
    <CrudPage<ProductGroupRecord>
      icon={Layers}
      title="گروه‌های کالا"
      description="کالاها در گروه‌ها دسته‌بندی می‌شوند و می‌توان به‌جای تک‌تک کالاها، برای کل گروه قیمت تعیین کرد"
      entity="گروه کالا"
      permission="product-groups"
      columns={columns}
      queryKey={queryKeys.productGroups}
      fetcher={productGroupsApi.page}
      remove={productGroupsApi.remove}
      deleteHint="گروهی که کالا دارد قابل حذف نیست."
      renderForm={(props) => <ProductGroupForm {...props} />}
    />
  )
}
