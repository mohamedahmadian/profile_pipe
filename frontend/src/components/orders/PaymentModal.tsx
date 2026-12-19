import { useEffect, useState } from 'react'
import { Controller, useWatch, type Control, type FieldErrors, type UseFormRegister, type UseFormSetValue } from 'react-hook-form'
import { useQuery } from '@tanstack/react-query'
import { z } from 'zod'
import { Banknote, CreditCard, Globe, Info, Landmark, Receipt } from 'lucide-react'
import { ordersApi, portalOrdersApi, salesApi } from '@/api/services'
import { Checkbox, Input, Textarea } from '@/components/ui/Field'
import { MoneyField } from '@/components/ui/MoneyInput'
import { queryKeys } from '@/hooks/queries'
import { formatNumber, formatRial, parseAmount } from '@/lib/format'
import { GATEWAY_LIMITS, PAYMENT_METHOD_LABEL } from '@/lib/orders'
import { amountRule, optionalText } from '@/lib/validation'
import { cn } from '@/lib/utils'
import type { GatewayStart, OrderDetail, OrderPaymentRecord, PaymentMethod, UploadedFile } from '@/types'
import { ActionFormModal } from './ActionFormModal'
import { CopyButton, ImageUpload } from './common'
import { ORDER_KEYS } from './keys'

const schema = z
  .object({
    method: z.enum(['RECEIPT', 'GATEWAY', 'CREDIT', 'CASH_CHEQUE']),
    amount: amountRule(),
    referenceNo: optionalText(60),
    receipt: z.custom<UploadedFile | null>(() => true),
    description: optionalText(300),
    approve: z.boolean(),
  })
  .refine((v) => v.method !== 'RECEIPT' || v.receipt !== null || v.referenceNo !== '', {
    path: ['receipt'],
    message: 'تصویر فیش یا شماره پیگیری را وارد کنید',
  })
  .refine((v) => v.method !== 'GATEWAY' || parseAmount(v.amount) >= GATEWAY_LIMITS.min, {
    path: ['amount'],
    message: `مبلغ پرداخت آنلاین باید حداقل ${formatNumber(GATEWAY_LIMITS.min)} ریال باشد`,
  })
  .refine((v) => v.method !== 'GATEWAY' || !(parseAmount(v.amount) > GATEWAY_LIMITS.max), {
    path: ['amount'],
    message: `سقف هر تراکنش آنلاین ${formatNumber(GATEWAY_LIMITS.max)} ریال است؛ پرداخت را در چند نوبت انجام دهید`,
  })
type Values = z.infer<typeof schema>

const METHODS: { value: PaymentMethod; icon: typeof Receipt; hint: string; staffOnly?: boolean; buyerOnly?: boolean }[] = [
  { value: 'GATEWAY', icon: Globe, hint: 'پرداخت فوری با کارت بانکی', buyerOnly: true },
  { value: 'RECEIPT', icon: Receipt, hint: 'تصویر فیش را بارگذاری کنید' },
  { value: 'CREDIT', icon: CreditCard, hint: 'از اعتبار حساب شما کسر می‌شود' },
  { value: 'CASH_CHEQUE', icon: Banknote, hint: 'ثبت توسط واحد مالی', staffOnly: true },
]

/** Amount to prefill for a method: the online gateway has a per-transaction cap. */
const defaultAmount = (method: PaymentMethod, remaining: number, credit: number) => {
  if (method === 'CREDIT') return Math.min(credit, remaining || credit)
  if (method === 'GATEWAY') return Math.min(remaining, GATEWAY_LIMITS.max)
  return remaining
}

interface Props {
  open: boolean
  onClose: () => void
  order: Pick<OrderDetail, 'id' | 'number' | 'status' | 'balance' | 'pendingPaid' | 'customer'>
  mode: 'staff' | 'buyer'
  /** Staff who may approve at once (finance). */
  canApprove?: boolean
  /** A payment that is still waiting for approval: the dialog then edits it instead of registering a new one. */
  payment?: OrderPaymentRecord | null
}

/** The stored receipt as the upload widget's value, so an edit keeps it unless the user replaces or removes it. */
const existingReceipt = (payment: OrderPaymentRecord | null | undefined): UploadedFile | null =>
  payment?.receiptFileId && payment.receiptUrl
    ? { id: payment.receiptFileId, originalName: 'فیش ثبت‌شده', mimeType: 'image/*', size: 0, url: payment.receiptUrl, createdAt: payment.createdAt }
    : null

export function PaymentModal({ open, onClose, order, mode, canApprove, payment }: Props) {
  const { data: info } = useQuery({ queryKey: queryKeys.salesInfo, queryFn: salesApi.info, enabled: open })
  const editing = Boolean(payment)
  const remaining = Math.max(0, Math.round(order.balance - order.pendingPaid + (payment?.amount ?? 0)))
  const credit = Math.max(0, order.customer.balance ?? 0)
  const extra = order.status === 'AWAITING_SETTLEMENT'
  const api = mode === 'staff' ? ordersApi : portalOrdersApi
  // Mirrors the method picked inside the form so the dialog's button and toast match it.
  const [method, setMethod] = useState<PaymentMethod>('RECEIPT')
  const online = method === 'GATEWAY'

  return (
    <ActionFormModal<Values, OrderDetail | GatewayStart>
      open={open}
      onClose={onClose}
      title={editing ? 'ویرایش پرداخت' : extra ? 'پرداخت مبلغ مانده' : 'پرداخت سفارش'}
      description={`سفارش شماره ${order.number.toLocaleString('fa-IR')} · مانده قابل پرداخت: ${formatRial(remaining)}`}
      submitLabel={editing ? 'ذخیره تغییرات' : online ? 'پرداخت آنلاین' : 'پرداخت سفارش'}
      schema={schema}
      defaultValues={{
        method: payment?.method === 'CASH_CHEQUE' ? 'CASH_CHEQUE' : 'RECEIPT',
        amount: payment ? String(payment.amount) : remaining ? String(remaining) : '',
        referenceNo: payment?.referenceNo ?? '',
        receipt: existingReceipt(payment),
        description: payment?.description ?? '',
        approve: false,
      }}
      save={(v) => {
        if (v.method === 'GATEWAY') return portalOrdersApi.startGatewayPayment(order.id, parseAmount(v.amount))
        const body = {
          method: v.method,
          amount: parseAmount(v.amount),
          referenceNo: v.referenceNo || null,
          receiptFileId: v.method === 'RECEIPT' ? (v.receipt?.id ?? null) : null,
          description: v.description || null,
        }
        if (payment) return api.updatePayment(order.id, payment.id, body)
        return api.addPayment(order.id, { ...body, approve: mode === 'staff' && canApprove ? v.approve : undefined })
      }}
      successMessage={
        editing
          ? 'پرداخت ویرایش شد'
          : online
            ? undefined
            : mode === 'buyer'
              ? 'پرداخت شما ثبت شد و پس از بررسی واحد مالی تایید می‌شود'
              : 'پرداخت ثبت شد'
      }
      onSuccess={(result) => {
        // Online payment: hand the buyer over to the bank gateway page.
        if ('paymentUrl' in result) window.location.assign(result.paymentUrl)
      }}
      invalidate={ORDER_KEYS}
    >
      {({ control, register, setValue, formState: { errors } }) => (
        <PaymentFields
          control={control}
          register={register}
          setValue={setValue}
          errors={errors}
          remaining={remaining}
          mode={mode}
          canApprove={Boolean(canApprove) && !editing}
          editing={editing}
          credit={credit}
          bank={info?.bank}
          onMethodChange={setMethod}
        />
      )}
    </ActionFormModal>
  )
}

type FieldsProps = {
  control: Control<Values>
  register: UseFormRegister<Values>
  setValue: UseFormSetValue<Values>
  errors: FieldErrors<Values>
  remaining: number
  mode: 'staff' | 'buyer'
  canApprove: boolean
  /** Editing a pending payment: only the manual methods (receipt / cash-cheque) can be chosen. */
  editing: boolean
  credit: number
  bank?: { name: string; owner: string; account: string; sheba: string }
  onMethodChange: (method: PaymentMethod) => void
}

function PaymentFields({ control, register, setValue, errors, remaining, mode, canApprove, editing, credit, bank, onMethodChange }: FieldsProps) {
  const method = useWatch({ control, name: 'method' })
  const hasBank = bank && (bank.account || bank.sheba)

  useEffect(() => {
    onMethodChange(method)
  }, [method, onMethodChange])

  return (
    <>
      <Controller
        control={control}
        name="method"
        render={({ field }) => (
          <fieldset>
            <legend className="mb-2 text-[13px] font-medium text-fg">روش پرداخت</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {METHODS.filter(
                (m) =>
                  (!m.staffOnly || mode === 'staff') &&
                  (!m.buyerOnly || mode === 'buyer') &&
                  (!editing || m.value === 'RECEIPT' || m.value === 'CASH_CHEQUE'),
              ).map(({ value, icon: Icon, hint }) => {
                const disabled = value === 'CREDIT' && credit <= 0
                const selected = field.value === value
                return (
                  <button
                    key={value}
                    type="button"
                    disabled={disabled}
                    onClick={() => {
                      field.onChange(value)
                      if (!editing) setValue('amount', String(defaultAmount(value, remaining, credit)))
                    }}
                    aria-pressed={selected}
                    className={cn(
                      'flex items-center gap-3 rounded-xl border-2 p-3 text-start transition disabled:cursor-not-allowed disabled:opacity-50',
                      selected ? 'border-primary bg-primary-soft' : 'border-line bg-surface hover:border-primary/50',
                    )}
                  >
                    <span className={cn('flex size-9 shrink-0 items-center justify-center rounded-lg', selected ? 'bg-primary text-primary-fg' : 'bg-surface-2 text-muted')}>
                      <Icon className="size-[18px]" aria-hidden />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-[13px] font-bold text-fg">{PAYMENT_METHOD_LABEL[value]}</span>
                      <span className="block text-[11px] text-muted">
                        {value === 'CREDIT' ? `اعتبار شما: ${formatRial(credit)}` : hint}
                      </span>
                    </span>
                  </button>
                )
              })}
            </div>
          </fieldset>
        )}
      />

      {method === 'RECEIPT' && hasBank && (
        <div className="rounded-xl border border-line bg-surface-2 p-3.5">
          <p className="mb-2 flex items-center gap-2 text-[13px] font-bold text-fg">
            <Landmark className="size-4 text-primary" aria-hidden />
            اطلاعات حساب فروشنده
          </p>
          <dl className="space-y-1 text-[13px]">
            {bank.name && (
              <div className="flex justify-between gap-3">
                <dt className="text-muted">بانک</dt>
                <dd className="text-fg">{bank.name}{bank.owner ? ` · ${bank.owner}` : ''}</dd>
              </div>
            )}
            {bank.account && (
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted">شماره حساب / کارت</dt>
                <dd dir="ltr" className="flex items-center gap-1 font-medium tabular-nums text-fg">
                  {bank.account}
                  <CopyButton text={bank.account} label="کپی شماره حساب" />
                </dd>
              </div>
            )}
            {bank.sheba && (
              <div className="flex items-center justify-between gap-3">
                <dt className="text-muted">شماره شبا</dt>
                <dd dir="ltr" className="flex items-center gap-1 font-medium tabular-nums text-fg">
                  {bank.sheba}
                  <CopyButton text={bank.sheba} label="کپی شماره شبا" />
                </dd>
              </div>
            )}
          </dl>
        </div>
      )}

      <MoneyField control={control} name="amount" label="مبلغ پرداخت" required error={errors.amount?.message} />

      {method === 'RECEIPT' && (
        <>
          <Controller
            control={control}
            name="receipt"
            render={({ field }) => (
              <ImageUpload
                value={field.value}
                onChange={field.onChange}
                label="افزودن تصویر فیش"
                hint="عکس بگیرید یا از گالری انتخاب کنید"
                error={errors.receipt?.message as string | undefined}
              />
            )}
          />
          <Input label="شماره پیگیری / سریال فیش" dir="ltr" className="text-start" error={errors.referenceNo?.message} {...register('referenceNo')} />
        </>
      )}
      {method === 'CASH_CHEQUE' && (
        <Input label="شماره چک / توضیح پرداخت" error={errors.referenceNo?.message} {...register('referenceNo')} />
      )}
      {method === 'GATEWAY' && (
        <div className="flex items-start gap-2.5 rounded-xl bg-info-soft px-3.5 py-3 text-[13px] leading-6 text-info-fg">
          <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
          <ul className="list-disc space-y-0.5 ps-4">
            <li>پس از ادامه، به صفحه درگاه بانکی منتقل می‌شوید و با کارت بانکی عضو شتاب و رمز پویا پرداخت می‌کنید.</li>
            <li>نتیجه پرداخت بلافاصله در سفارش ثبت و تایید می‌شود و نیازی به ارسال فیش نیست.</li>
            <li>سقف هر تراکنش {formatNumber(GATEWAY_LIMITS.max / 10)} تومان است؛ مبالغ بیشتر را در چند نوبت پرداخت کنید.</li>
          </ul>
        </div>
      )}

      {method !== 'GATEWAY' && <Textarea label="توضیحات" rows={2} error={errors.description?.message} {...register('description')} />}

      {mode === 'staff' && canApprove && (
        <Checkbox
          label="پرداخت بررسی شده است و همین حالا تایید شود"
          description="در غیر این صورت در صف تایید واحد مالی می‌ماند"
          {...register('approve')}
        />
      )}
    </>
  )
}
