import { Controller, useWatch, type Control, type FieldErrors } from 'react-hook-form'
import { z } from 'zod'
import { Scale } from 'lucide-react'
import { ordersApi } from '@/api/services'
import { Input, Textarea } from '@/components/ui/Field'
import { NumberField } from '@/components/ui/MoneyInput'
import { formatKg, formatRial, parseAmount } from '@/lib/format'
import { exactWeightKg } from '@/lib/orders'
import { optionalText, weightRule } from '@/lib/validation'
import { cn } from '@/lib/utils'
import type { OrderDetail, OrderItemRecord, UploadedFile } from '@/types'
import { ActionFormModal } from './ActionFormModal'
import { ImageUpload } from './common'
import { ORDER_KEYS } from './keys'
import { ProductLink } from './ProductDetail'

const num = (text: string | undefined) => {
  const n = parseAmount(text ?? '')
  return Number.isFinite(n) ? n : 0
}
const round3 = (n: number) => Math.round(n * 1000) / 1000
const money = (kg: number, price: number) => Math.round(kg * price)

// ---------------------------------------------------------------- approximate weights (before remittance)

const weightsSchema = z.record(z.string(), weightRule('وزن تقریبی'))
type WeightValues = z.infer<typeof weightsSchema>

export function EditWeightsModal({ open, onClose, order }: { open: boolean; onClose: () => void; order: OrderDetail }) {
  const defaults = Object.fromEntries(order.items.map((i) => [i.id, String(i.approxWeightKg)]))
  return (
    <ActionFormModal<WeightValues, OrderDetail>
      open={open}
      onClose={onClose}
      title="اصلاح وزن تقریبی"
      description="وزن تقریبی هر ردیف را در صورت نیاز اصلاح کنید؛ مبلغ پیش‌فاکتور دوباره محاسبه و به مشتری پیامک می‌شود"
      submitLabel="ثبت اصلاحات"
      schema={weightsSchema}
      defaultValues={defaults}
      save={(values) => ordersApi.updateItems(order.id, order.items.map((i) => ({ itemId: i.id, approxWeightKg: num(values[i.id]) })))}
      successMessage="وزن تقریبی اصلاح شد"
      invalidate={ORDER_KEYS}
    >
      {({ control, formState: { errors } }) => <WeightRows order={order} control={control} errors={errors} />}
    </ActionFormModal>
  )
}

function WeightRows({
  order,
  control,
  errors,
}: {
  order: OrderDetail
  control: Control<WeightValues>
  errors: FieldErrors<WeightValues>
}) {
  const values = useWatch({ control }) as WeightValues
  const subtotal = order.items.reduce((s, i) => s + money(num(values[i.id]), i.pricePerKg), 0)
  const vat = Math.round((subtotal * order.vatPercent) / 100)
  return (
    <>
      <ul className="space-y-3">
        {order.items.map((item) => (
          <li key={item.id} className="rounded-xl border border-line p-3">
            <div className="mb-2 flex items-start justify-between gap-3">
              <p className="text-sm font-bold text-fg">
                <ProductLink productId={item.productId} name={item.productName} mode="staff" />
              </p>
              <p className="shrink-0 text-xs text-muted">{item.bundleCount.toLocaleString('fa-IR')} بسته</p>
            </div>
            <NumberField
              control={control}
              name={item.id}
              label="وزن تقریبی"
              decimals={3}
              unit="کیلوگرم"
              error={errors[item.id]?.message as string | undefined}
              hint={`قیمت هر کیلو ${formatRial(item.pricePerKg)} · مبلغ ردیف: ${formatRial(money(num(values[item.id]), item.pricePerKg))}`}
            />
          </li>
        ))}
      </ul>
      <div className="rounded-xl bg-surface-2 p-3.5 text-sm">
        <div className="flex justify-between py-0.5">
          <span className="text-muted">جمع کالاها</span>
          <span className="font-medium text-fg">{formatRial(subtotal)}</span>
        </div>
        <div className="flex justify-between py-0.5">
          <span className="text-muted">مالیات ({order.vatPercent.toLocaleString('fa-IR')}٪)</span>
          <span className="font-medium text-fg">{formatRial(vat)}</span>
        </div>
        <div className="mt-1 flex justify-between border-t border-line pt-2 font-bold">
          <span>مبلغ قابل پرداخت</span>
          <span>{formatRial(subtotal + vat)}</span>
        </div>
      </div>
    </>
  )
}

// ---------------------------------------------------------------- confirm final weights (after weighing)

const confirmSchema = z.object({})
type ConfirmValues = z.infer<typeof confirmSchema>

/** Confirms the exact weights recorded at the scale; the final amount and the settlement are computed from them. */
export function FinalizeModal({ open, onClose, order }: { open: boolean; onClose: () => void; order: OrderDetail }) {
  const subtotal = order.items.reduce((s, i) => s + money(exactWeightKg(i), i.pricePerKg), 0)
  const finalPayable = subtotal + Math.round((subtotal * order.vatPercent) / 100)
  const balance = finalPayable - order.approvedPaid
  const approxTotal = order.items.reduce((s, i) => s + i.approxWeightKg, 0)
  const actualTotal = round3(order.items.reduce((s, i) => s + exactWeightKg(i), 0))
  const diff = round3(actualTotal - approxTotal)

  return (
    <ActionFormModal<ConfirmValues, OrderDetail>
      open={open}
      onClose={onClose}
      title="تایید وزن نهایی کالاها"
      description="وزن دقیق هر کالا (به‌طور پیش‌فرض برابر وزن تقریبی، مگر در باسکول اصلاح شده باشد) ملاک است؛ پس از تایید، مبلغ نهایی محاسبه و حساب مشتری تسویه می‌شود"
      submitLabel="تایید و محاسبه مبلغ نهایی"
      size="lg"
      schema={confirmSchema}
      defaultValues={{}}
      save={() => ordersApi.finalize(order.id)}
      successMessage="وزن و مبلغ نهایی ثبت شد"
      invalidate={ORDER_KEYS}
    >
      {() => (
        <>
          <div className="overflow-x-auto rounded-xl border border-line">
            <table className="w-full text-sm">
              <thead className="bg-surface-2 text-xs text-muted">
                <tr>
                  <th className="px-3 py-2 text-start font-medium">کالا</th>
                  <th className="px-3 py-2 text-end font-medium">وزن تقریبی</th>
                  <th className="px-3 py-2 text-end font-medium">وزن دقیق</th>
                  <th className="px-3 py-2 text-end font-medium">مبلغ نهایی</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {order.items.map((item) => (
                  <tr key={item.id}>
                    <td className="px-3 py-2.5 font-medium text-fg">
                      <ProductLink productId={item.productId} name={item.productName} mode="staff" />
                    </td>
                    <td className="px-3 py-2.5 text-end text-muted">{formatKg(item.approxWeightKg)}</td>
                    <td className="px-3 py-2.5 text-end font-bold text-fg">{formatKg(exactWeightKg(item))}</td>
                    <td className="px-3 py-2.5 text-end">{formatRial(money(exactWeightKg(item), item.pricePerKg))}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="bg-surface-2 font-bold">
                <tr>
                  <td className="px-3 py-2.5">جمع</td>
                  <td className="px-3 py-2.5 text-end">{formatKg(approxTotal)}</td>
                  <td className="px-3 py-2.5 text-end">{formatKg(actualTotal)}</td>
                  <td className="px-3 py-2.5 text-end">{formatRial(subtotal)}</td>
                </tr>
              </tfoot>
            </table>
          </div>

          <div
            className={cn(
              'rounded-xl border px-3.5 py-2.5 text-sm',
              diff === 0 ? 'border-success/40 bg-success-soft text-success-fg' : 'border-warning/40 bg-warning-soft text-warning-fg',
            )}
            role="status"
          >
            {diff === 0
              ? 'وزن دقیق سفارش با وزن تقریبی برابر است'
              : `وزن دقیق سفارش ${formatKg(Math.abs(diff))} ${diff > 0 ? 'بیشتر' : 'کمتر'} از وزن تقریبی است`}
          </div>

          <div className="rounded-xl bg-surface-2 p-3.5 text-sm">
            <div className="flex justify-between py-0.5">
              <span className="text-muted">مبلغ نهایی (با مالیات)</span>
              <span className="font-bold text-fg">{formatRial(finalPayable)}</span>
            </div>
            <div className="flex justify-between py-0.5">
              <span className="text-muted">پرداخت‌های تاییدشده</span>
              <span className="font-medium text-fg">{formatRial(order.approvedPaid)}</span>
            </div>
            <div className={cn('mt-1 flex justify-between border-t border-line pt-2 font-bold', balance > 0 ? 'text-danger-fg' : balance < 0 ? 'text-success-fg' : 'text-fg')}>
              <span>{balance > 0 ? 'مانده بدهی مشتری' : balance < 0 ? 'اضافه‌پرداخت (بستانکاری مشتری)' : 'تسویه کامل'}</span>
              <span>{formatRial(Math.abs(balance))}</span>
            </div>
          </div>
        </>
      )}
    </ActionFormModal>
  )
}

// ---------------------------------------------------------------- weighbridge (exact weight of one item)

const weighSchema = z.object({
  weight: weightRule('وزن دقیق', { max: 1_000_000 }),
  ticket: z.custom<UploadedFile | null>(() => true),
  note: optionalText(300),
})
type WeighValues = z.infer<typeof weighSchema>

export function WeighModal({ open, onClose, order, item }: { open: boolean; onClose: () => void; order: OrderDetail; item: OrderItemRecord | null }) {
  return (
    <ActionFormModal<WeighValues, OrderDetail>
      open={open && Boolean(item)}
      onClose={onClose}
      title="اصلاح وزن دقیق کالا"
      description={item ? `${item.productName} · وزن تقریبی: ${formatKg(item.approxWeightKg)}` : undefined}
      submitLabel="ثبت وزن"
      schema={weighSchema}
      defaultValues={{ weight: item ? String(exactWeightKg(item)) : '', ticket: null, note: item?.weighing?.note ?? '' }}
      save={(v) =>
        ordersApi.weigh(order.id, { orderItemId: item!.id, weightKg: num(v.weight), ticketFileId: v.ticket?.id ?? null, note: v.note || null })
      }
      successMessage="وزن ثبت شد"
      invalidate={ORDER_KEYS}
    >
      {({ register, control, formState: { errors } }) => (
        <>
          <NumberField
            control={control}
            name="weight"
            label="وزن دقیق کالا"
            required
            decimals={3}
            unit="کیلوگرم"
            autoFocus
            placeholder="مثلاً ۱۵٬۰۰۰"
            className="text-lg font-bold"
            startIcon={<Scale className="size-4" />}
            error={errors.weight?.message}
          />
          <Controller
            control={control}
            name="ticket"
            render={({ field }) => (
              <ImageUpload value={field.value} onChange={field.onChange} label="بارگذاری قبض باسکول (اختیاری)" hint="عکس قبض را بگیرید یا انتخاب کنید" />
            )}
          />
          <Textarea label="توضیحات" rows={2} error={errors.note?.message} {...register('note')} />
        </>
      )}
    </ActionFormModal>
  )
}

// ---------------------------------------------------------------- remittance number

const remittanceSchema = z.object({
  number: z
    .string()
    .trim()
    .min(1, 'شماره حواله الزامی است')
    .refine((v) => /^[0-9]{3,20}$/.test(parseDigits(v)), 'شماره حواله باید ۳ تا ۲۰ رقم باشد'),
})
const parseDigits = (v: string) => v.replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))

export function RemittanceModal({ open, onClose, order }: { open: boolean; onClose: () => void; order: OrderDetail }) {
  return (
    <ActionFormModal<z.infer<typeof remittanceSchema>, OrderDetail>
      open={open}
      onClose={onClose}
      title="ویرایش شماره حواله"
      description="شماره حواله به‌صورت خودکار صادر شده است؛ در صورت نیاز (مثلاً هماهنگی با دفتر کل) آن را تغییر دهید"
      submitLabel="ذخیره شماره"
      size="sm"
      schema={remittanceSchema}
      defaultValues={{ number: order.remittanceNumber ?? '' }}
      save={(v) => ordersApi.updateRemittance(order.id, parseDigits(v.number))}
      successMessage="شماره حواله ویرایش شد"
      invalidate={ORDER_KEYS}
    >
      {({ register, formState: { errors } }) => (
        <Input label="شماره حواله" required dir="ltr" className="text-start tabular-nums" inputMode="numeric" error={errors.number?.message} {...register('number')} />
      )}
    </ActionFormModal>
  )
}

// ---------------------------------------------------------------- finance notes

const notesSchema = z.object({ financeNote: optionalText(1000), loadingFeeNote: optionalText(500) })

export function NotesModal({ open, onClose, order }: { open: boolean; onClose: () => void; order: OrderDetail }) {
  return (
    <ActionFormModal<z.infer<typeof notesSchema>, OrderDetail>
      open={open}
      onClose={onClose}
      title="یادداشت‌های مالی"
      submitLabel="ذخیره یادداشت"
      schema={notesSchema}
      defaultValues={{ financeNote: order.financeNote ?? '', loadingFeeNote: order.loadingFeeNote ?? '' }}
      save={(v) => ordersApi.updateNotes(order.id, { financeNote: v.financeNote || null, loadingFeeNote: v.loadingFeeNote || null })}
      successMessage="یادداشت ثبت شد"
      invalidate={ORDER_KEYS}
    >
      {({ register, formState: { errors } }) => (
        <>
          <Textarea
            label="یادداشت داخلی واحد مالی"
            rows={3}
            hint="فقط کارکنان می‌بینند"
            error={errors.financeNote?.message}
            {...register('financeNote')}
          />
          <Textarea
            label="یادداشت هزینه بارگیری (قابل مشاهده برای خریدار)"
            rows={2}
            hint="این مبلغ در محاسبات فاکتور دخالت ندارد"
            error={errors.loadingFeeNote?.message}
            {...register('loadingFeeNote')}
          />
        </>
      )}
    </ActionFormModal>
  )
}
