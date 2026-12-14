import { Link, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ArrowRight, Printer } from 'lucide-react'
import { ordersApi, portalOrdersApi, salesApi } from '@/api/services'
import { Button } from '@/components/ui/Button'
import { ErrorState } from '@/components/ui/ErrorState'
import { PageSkeleton } from '@/components/ui/Feedback'
import { queryKeys } from '@/hooks/queries'
import { useIsBuyer } from '@/hooks/useIsBuyer'
import { formatJalaliDate } from '@/lib/date'
import { formatKg, formatNumber } from '@/lib/format'

/** Printable proforma / final invoice (`/print/orders/:id/proforma|final`). Always light, A4-shaped. */
export default function OrderPrintPage() {
  const { id = '', kind = 'proforma' } = useParams()
  const buyer = useIsBuyer()
  const final = kind === 'final'
  const order = useQuery({ queryKey: [...queryKeys.order, 'print', buyer, id], queryFn: () => (buyer ? portalOrdersApi.get(id) : ordersApi.get(id)) })
  const info = useQuery({ queryKey: queryKeys.salesInfo, queryFn: salesApi.info })

  if (order.isLoading || info.isLoading) return <div className="mx-auto max-w-3xl p-6"><PageSkeleton /></div>
  if (order.error || info.error || !order.data || !info.data) return <ErrorState error={order.error ?? info.error} onRetry={() => { void order.refetch(); void info.refetch() }} />

  const o = order.data
  const s = info.data
  const useFinal = final && o.finalPayable !== null
  const rows = o.items.map((item) => ({
    name: item.productName,
    bundles: item.bundleCount,
    weight: useFinal ? (item.actualWeightKg ?? item.approxWeightKg) : item.approxWeightKg,
    price: item.pricePerKg,
    amount: useFinal ? (item.finalAmount ?? item.approxAmount) : item.approxAmount,
  }))
  const subtotal = useFinal ? (o.finalSubtotal ?? o.subtotal) : o.subtotal
  const vat = useFinal ? (o.finalVatAmount ?? o.vatAmount) : o.vatAmount
  const total = useFinal ? (o.finalPayable ?? o.payableAmount) : o.payableAmount
  const weight = useFinal ? (o.actualWeightKg ?? o.approxWeightKg) : o.approxWeightKg
  const backTo = buyer ? `/portal/orders/${o.id}` : `/orders/${o.id}`

  const cell = 'border border-slate-300 px-2 py-1.5'
  const head = `${cell} bg-slate-100 text-center font-bold`

  return (
    <div className="min-h-dvh bg-slate-200 py-6 print:bg-white print:py-0">
      <div className="mx-auto mb-4 flex max-w-[210mm] items-center justify-between gap-2 px-3 print:hidden">
        <Link to={backTo}>
          <Button variant="secondary" icon={<ArrowRight className="size-4" />}>
            بازگشت
          </Button>
        </Link>
        <Button icon={<Printer className="size-4" />} onClick={() => window.print()}>
          چاپ
        </Button>
      </div>

      <article className="mx-auto max-w-[210mm] bg-white p-6 text-[13px] leading-7 text-slate-900 shadow-card sm:p-10 print:max-w-none print:p-0 print:shadow-none">
        <header className="flex items-start justify-between gap-4 border-b-2 border-slate-900 pb-4">
          <div>
            <h1 className="text-xl font-extrabold">{useFinal ? 'فاکتور نهایی فروش' : final ? 'فاکتور فروش (پیش از توزین)' : 'پیش‌فاکتور فروش'}</h1>
            <p className="font-bold">{s.seller.name || '—'}</p>
          </div>
          <dl className="space-y-0.5 text-end">
            <div>
              <dt className="inline text-slate-500">شماره سفارش: </dt>
              <dd className="inline font-bold">{formatNumber(o.number)}</dd>
            </div>
            <div>
              <dt className="inline text-slate-500">تاریخ: </dt>
              <dd className="inline font-bold">{formatJalaliDate(useFinal && o.finalizedAt ? o.finalizedAt : o.createdAt)}</dd>
            </div>
            {o.remittanceNumber && (
              <div>
                <dt className="inline text-slate-500">شماره حواله: </dt>
                <dd dir="ltr" className="inline font-bold">{o.remittanceNumber}</dd>
              </div>
            )}
          </dl>
        </header>

        <section className="mt-4 grid gap-4 sm:grid-cols-2 print:grid-cols-2">
          <div className="rounded-lg border border-slate-300 p-3">
            <h2 className="mb-1 font-bold">مشخصات فروشنده</h2>
            <p>شناسه ملی: {s.seller.nationalId || '—'} · کد اقتصادی: {s.seller.economicCode || '—'}</p>
            <p>کد پستی: {s.seller.postalCode || '—'} · تلفن: {s.seller.phone || '—'}</p>
            <p>نشانی: {s.seller.address || '—'}</p>
          </div>
          <div className="rounded-lg border border-slate-300 p-3">
            <h2 className="mb-1 font-bold">مشخصات خریدار</h2>
            <p>نام: {o.customer.name}</p>
            <p>{o.customer.type === 'LEGAL' ? 'شناسه ملی' : 'کد ملی'}: {o.customer.nationalId || '—'} · موبایل: {o.customer.phone}</p>
            <p>نشانی: {o.customer.address || '—'}</p>
          </div>
        </section>

        <table className="mt-4 w-full border-collapse text-center">
          <thead>
            <tr>
              <th className={head}>ردیف</th>
              <th className={`${head} text-start`}>شرح کالا</th>
              <th className={head}>تعداد بسته</th>
              <th className={head}>{useFinal ? 'وزن واقعی (کیلوگرم)' : 'وزن تقریبی (کیلوگرم)'}</th>
              <th className={head}>فی (ریال/کیلو)</th>
              <th className={head}>مبلغ (ریال)</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i}>
                <td className={cell}>{formatNumber(i + 1)}</td>
                <td className={`${cell} text-start`}>{r.name}</td>
                <td className={cell}>{formatNumber(r.bundles)}</td>
                <td className={cell}>{formatNumber(r.weight)}</td>
                <td className={cell}>{formatNumber(r.price)}</td>
                <td className={`${cell} font-bold`}>{formatNumber(r.amount)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td colSpan={3} className={`${cell} text-start font-bold`}>جمع وزن</td>
              <td colSpan={3} className={`${cell} text-start`}>{formatKg(weight)}</td>
            </tr>
            <tr>
              <td colSpan={5} className={`${cell} text-start`}>جمع کالاها</td>
              <td className={cell}>{formatNumber(subtotal)}</td>
            </tr>
            <tr>
              <td colSpan={5} className={`${cell} text-start`}>مالیات بر ارزش افزوده ({formatNumber(o.vatPercent)}٪)</td>
              <td className={cell}>{formatNumber(vat)}</td>
            </tr>
            <tr className="bg-slate-100 text-sm font-extrabold">
              <td colSpan={5} className={`${cell} text-start`}>مبلغ قابل پرداخت</td>
              <td className={cell}>{formatNumber(total)}</td>
            </tr>
            {useFinal && (
              <>
                <tr>
                  <td colSpan={5} className={`${cell} text-start`}>جمع پرداخت‌های تایید شده</td>
                  <td className={cell}>{formatNumber(o.approvedPaid)}</td>
                </tr>
                <tr>
                  <td colSpan={5} className={`${cell} text-start font-bold`}>{o.balance > 0 ? 'مانده بدهی' : o.balance < 0 ? 'بستانکاری خریدار' : 'مانده'}</td>
                  <td className={`${cell} font-bold`}>{formatNumber(Math.abs(o.balance))}</td>
                </tr>
              </>
            )}
          </tfoot>
        </table>

        {!useFinal && (
          <p className="mt-3 text-slate-600">
            وزن‌ها تقریبی است؛ مبلغ نهایی پس از بارگیری و توزین در باسکول بر اساس وزن واقعی محاسبه و تسویه می‌شود.
            {o.priceExpiresAt && ` اعتبار قیمت تا ${formatJalaliDate(o.priceExpiresAt)}.`}
          </p>
        )}
        {final && !useFinal && <p className="mt-2 font-bold text-slate-700">وزن نهایی هنوز ثبت نشده است.</p>}

        {!useFinal && (s.bank.account || s.bank.sheba) && (
          <section className="mt-4 rounded-lg border border-slate-300 p-3">
            <h2 className="mb-1 font-bold">اطلاعات حساب برای پرداخت</h2>
            <p>
              {s.bank.name} · به نام {s.bank.owner}
            </p>
            {s.bank.account && <p>شماره حساب / کارت: <span dir="ltr" className="font-bold">{s.bank.account}</span></p>}
            {s.bank.sheba && <p>شماره شبا: <span dir="ltr" className="font-bold">{s.bank.sheba}</span></p>}
          </section>
        )}

        {s.proformaNote && !useFinal && <p className="mt-3 whitespace-pre-line text-slate-700">{s.proformaNote}</p>}
        {o.loadingFeeNote && <p className="mt-3 text-slate-700">توضیحات هزینه بارگیری: {o.loadingFeeNote}</p>}

        <footer className="mt-10 grid grid-cols-2 gap-6 text-center text-slate-600">
          <div className="border-t border-slate-400 pt-2">مهر و امضای فروشنده</div>
          <div className="border-t border-slate-400 pt-2">امضای خریدار</div>
        </footer>
      </article>
    </div>
  )
}
