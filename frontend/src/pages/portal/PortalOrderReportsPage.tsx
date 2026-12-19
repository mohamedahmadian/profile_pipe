import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { BarChart3, CheckCircle2, Clock, Package, Scale, ShoppingCart, Wallet, XCircle } from 'lucide-react'
import { portalApi } from '@/api/services'
import { OrderStatusBadge } from '@/components/orders/OrderStepper'
import { DataTable, type Column } from '@/components/table/DataTable'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { DateTimeCell } from '@/components/ui/DateTimeCell'
import { JalaliDatePicker } from '@/components/ui/JalaliDatePicker'
import { PageHeader } from '@/components/ui/PageHeader'
import { SearchableSelect, toOptions } from '@/components/ui/SearchableSelect'
import { queryKeys } from '@/hooks/queries'
import { formatJalaliDateTime } from '@/lib/date'
import { formatKg, formatNumber, formatRial } from '@/lib/format'
import { endOfIsoDay, formatJalaliIsoDay, JALALI_MONTHS, parseIsoDay, startOfIsoDay, toIsoDay, toJalali } from '@/lib/jalali'
import { STATUS_OPTIONS } from '@/lib/orders'
import { CategoryBarChart, DailyBarChart, Kpi, RangeTabs, ReportBody, useReportRange } from '@/pages/reports/shared'
import type { PortalOrderReport } from '@/types'

type PeriodBucket = { key: string; label: string; day: string; orders: number; amount: number; weightKg: number; completed: number }

/** Saturday of the Jalali week that contains this ISO day. */
function weekStartIso(isoDay: string) {
  const date = parseIsoDay(isoDay)
  if (!date) return isoDay
  date.setDate(date.getDate() - ((date.getDay() + 1) % 7))
  return toIsoDay(date)
}

function groupDaily(daily: PortalOrderReport['daily'], mode: 'week' | 'month'): PeriodBucket[] {
  const map = new Map<string, PeriodBucket>()
  for (const row of daily) {
    const date = parseIsoDay(row.day)
    if (!date) continue
    const jalali = toJalali(date)
    const key = mode === 'week' ? weekStartIso(row.day) : `${jalali.year}-${String(jalali.month).padStart(2, '0')}`
    const label = mode === 'week' ? `هفته ${formatJalaliIsoDay(key)}` : `${JALALI_MONTHS[jalali.month - 1]} ${jalali.year.toLocaleString('fa-IR', { useGrouping: false })}`
    const bucket = map.get(key) ?? { key, label, day: mode === 'week' ? key : row.day, orders: 0, amount: 0, weightKg: 0, completed: 0 }
    if (mode === 'month' && row.day < bucket.day) bucket.day = row.day
    bucket.orders += row.orders
    bucket.amount += row.amount
    bucket.weightKg += row.weightKg
    bucket.completed += row.completed
    map.set(key, bucket)
  }
  return [...map.values()].sort((a, b) => a.key.localeCompare(b.key))
}

type OrderRow = PortalOrderReport['items'][number]
type ProductRow = PortalOrderReport['byProduct'][number]

const orderColumns: Column<OrderRow>[] = [
  {
    key: 'number',
    header: 'شماره',
    primary: true,
    value: (o) => o.number,
    cell: (o) => <span className="font-bold text-primary">#{formatNumber(o.number)}</span>,
  },
  {
    key: 'items',
    header: 'کالاها',
    sortable: false,
    value: (o) => o.itemsSummary.join('، '),
    cell: (o) => <span className="line-clamp-2 max-w-72 text-[13px]">{o.itemsSummary.join('، ') || '—'}</span>,
  },
  { key: 'weightKg', header: 'وزن', cell: (o) => formatKg(o.weightKg) },
  { key: 'amount', header: 'مبلغ', cell: (o) => <span className="font-bold text-fg">{formatRial(Math.round(o.amount))}</span> },
  { key: 'paidAmount', header: 'پرداخت‌شده', cell: (o) => formatRial(Math.round(o.paidAmount)) },
  {
    key: 'status',
    header: 'وضعیت',
    sortable: false,
    value: (o) => o.statusTitle,
    cell: (o) => <OrderStatusBadge status={o.status} />,
  },
  {
    key: 'createdAt',
    header: 'ثبت',
    value: (o) => formatJalaliDateTime(o.createdAt),
    sortValue: (o) => new Date(o.createdAt).getTime(),
    cell: (o) => <DateTimeCell value={o.createdAt} />,
  },
]

const productColumns: Column<ProductRow>[] = [
  { key: 'productName', header: 'کالا', primary: true },
  { key: 'groupName', header: 'گروه' },
  { key: 'orders', header: 'تعداد سفارش', cell: (r) => formatNumber(r.orders) },
  { key: 'bundles', header: 'بسته', cell: (r) => formatNumber(r.bundles) },
  { key: 'weightKg', header: 'وزن', cell: (r) => formatKg(r.weightKg) },
  { key: 'amount', header: 'مبلغ', cell: (r) => <span className="font-bold text-fg">{formatRial(Math.round(r.amount))}</span> },
]

export default function PortalOrderReportsPage() {
  const navigate = useNavigate()
  const { days, setDays, range: presetRange } = useReportRange()
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [status, setStatus] = useState('')
  const [groupId, setGroupId] = useState('')
  const [productId, setProductId] = useState('')

  const customRange = Boolean(dateFrom || dateTo)
  const range = useMemo(() => {
    if (!customRange) return presetRange
    return {
      from: dateFrom ? startOfIsoDay(dateFrom) : undefined,
      to: dateTo ? endOfIsoDay(dateTo) : new Date().toISOString(),
    }
  }, [customRange, dateFrom, dateTo, presetRange])

  const params = useMemo(
    () => ({
      ...range,
      status: status || undefined,
      productId: productId || undefined,
      groupId: !productId && groupId ? groupId : undefined,
    }),
    [range, status, productId, groupId],
  )

  const groups = useQuery({ queryKey: [...queryKeys.portal, 'product-groups'], queryFn: portalApi.productGroups })
  const products = useQuery({ queryKey: [...queryKeys.portal, 'products'], queryFn: portalApi.products })
  const query = useQuery({
    queryKey: [...queryKeys.portal, 'order-reports', params],
    queryFn: () => portalApi.orderReports(params),
  })

  const productOptions = useMemo(() => {
    const rows = (products.data ?? []).filter((p) => !groupId || p.groupId === groupId)
    return rows.map((p) => ({ value: p.id, label: p.name, hint: p.groupName }))
  }, [products.data, groupId])

  const weekly = useMemo(() => groupDaily(query.data?.daily ?? [], 'week'), [query.data])
  const monthly = useMemo(() => groupDaily(query.data?.daily ?? [], 'month'), [query.data])
  const weeklyOrders = useMemo(
    () =>
      weekly.map((d) => ({
        day: d.day,
        value: d.orders,
        headline: `${formatNumber(d.orders)} سفارش`,
        lines: [`تکمیل‌شده: ${formatNumber(d.completed)}`, formatKg(d.weightKg), formatRial(Math.round(d.amount))],
      })),
    [weekly],
  )
  const weeklyAmount = useMemo(
    () =>
      weekly.map((d) => ({
        day: d.day,
        value: Math.round(d.amount / 1_000_000),
        headline: formatRial(Math.round(d.amount)),
        lines: [`${formatNumber(d.orders)} سفارش · ${formatKg(d.weightKg)}`],
      })),
    [weekly],
  )
  const weeklyWeight = useMemo(
    () =>
      weekly.map((d) => ({
        day: d.day,
        value: Math.round(d.weightKg),
        headline: formatKg(d.weightKg),
        lines: [`${formatNumber(d.orders)} سفارش · ${formatRial(Math.round(d.amount))}`],
      })),
    [weekly],
  )
  const monthlyOrders = useMemo(
    () => monthly.map((d) => ({ label: d.label, value: d.orders, headline: `${formatNumber(d.orders)} سفارش · ${formatRial(Math.round(d.amount))}` })),
    [monthly],
  )
  const monthlyAmount = useMemo(
    () => monthly.map((d) => ({ label: d.label, value: Math.round(d.amount / 1_000_000), headline: formatRial(Math.round(d.amount)) })),
    [monthly],
  )
  const monthlyWeight = useMemo(
    () => monthly.map((d) => ({ label: d.label, value: Math.round(d.weightKg), headline: formatKg(d.weightKg) })),
    [monthly],
  )
  const statusChart = useMemo(
    () =>
      (query.data?.byStatus ?? []).map((s) => ({
        label: s.title,
        value: s.count,
        headline: `${formatNumber(s.count)} سفارش · ${formatRial(Math.round(s.amount))}`,
      })),
    [query.data],
  )
  const groupChart = useMemo(
    () =>
      (query.data?.byGroup ?? []).map((g) => ({
        label: g.groupName,
        value: Math.round(g.amount / 1_000_000),
        headline: `${formatRial(Math.round(g.amount))} · ${formatKg(g.weightKg)}`,
      })),
    [query.data],
  )
  const productChart = useMemo(
    () =>
      (query.data?.byProduct ?? []).slice(0, 8).map((p) => ({
        label: p.productName,
        value: Math.round(p.weightKg),
        headline: `${formatKg(p.weightKg)} · ${formatRial(Math.round(p.amount))}`,
      })),
    [query.data],
  )

  const scoped = Boolean(productId || groupId)
  const activeFilterCount = [status, groupId, productId, dateFrom, dateTo].filter(Boolean).length
  const clearFilters = () => {
    setStatus('')
    setGroupId('')
    setProductId('')
    setDateFrom('')
    setDateTo('')
  }

  return (
    <>
      <PageHeader
        icon={BarChart3}
        title="گزارش سفارش‌ها"
        description="آمار عددی، نمودار و جزئیات سفارش‌های شما بر اساس بازه زمانی، وضعیت، گروه کالا و کالا"
      />

      <RangeTabs
        days={customRange ? 0 : days}
        onChange={(next) => {
          setDays(next)
          setDateFrom('')
          setDateTo('')
        }}
      />

      <Card className="mb-5 p-4">
        <div className="mb-3 flex items-center justify-between gap-3">
          <p className="text-sm font-bold text-fg">پارامترهای گزارش</p>
          {activeFilterCount > 0 && (
            <Button variant="ghost" size="sm" onClick={clearFilters}>
              پاک کردن فیلترها
            </Button>
          )}
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
          <JalaliDatePicker label="از تاریخ" size="compact" value={dateFrom} max={dateTo || undefined} onChange={setDateFrom} />
          <JalaliDatePicker label="تا تاریخ" size="compact" value={dateTo} min={dateFrom || undefined} onChange={setDateTo} />
          <SearchableSelect label="وضعیت" size="compact" options={STATUS_OPTIONS} value={status} onChange={setStatus} allLabel="همه وضعیت‌ها" />
          <SearchableSelect
            label="گروه کالا"
            size="compact"
            options={toOptions(groups.data)}
            value={groupId}
            onChange={(value) => {
              setGroupId(value)
              setProductId('')
            }}
            allLabel="همه گروه‌ها"
          />
          <SearchableSelect label="کالا" size="compact" options={productOptions} value={productId} onChange={setProductId} allLabel="همه کالاها" />
        </div>
      </Card>

      <ReportBody query={query}>
        {(data) => (
          <>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <Kpi icon={ShoppingCart} label="تعداد سفارش" value={formatNumber(data.totals.orders)} />
              <Kpi icon={CheckCircle2} label="تکمیل‌شده" value={formatNumber(data.totals.completed)} tone="success" />
              <Kpi icon={Clock} label="در جریان" value={formatNumber(data.totals.open)} tone="warning" />
              <Kpi icon={XCircle} label="لغو شده" value={formatNumber(data.totals.canceled)} tone="danger" />
              <Kpi icon={Wallet} label={scoped ? 'جمع مبلغ کالا' : 'جمع مبلغ'} value={formatRial(Math.round(data.totals.amount))} tone="success" />
              {!scoped && <Kpi icon={Wallet} label="پرداخت‌شده" value={formatRial(Math.round(data.totals.paidAmount))} />}
              {!scoped && <Kpi icon={Wallet} label="مانده پرداخت" value={formatRial(Math.round(data.totals.remaining))} tone="warning" />}
              <Kpi icon={Scale} label={scoped ? 'جمع وزن کالا' : 'جمع وزن'} value={formatKg(data.totals.weightKg)} tone="warning" />
              <Kpi icon={ShoppingCart} label="میانگین مبلغ سفارش" value={formatRial(Math.round(data.totals.avgAmount))} />
              <Kpi icon={Scale} label="میانگین وزن سفارش" value={formatKg(data.totals.avgWeightKg)} />
              <Kpi
                icon={Package}
                label="کالای پرمبلغ"
                value={data.totals.topProductName ? `${data.totals.topProductName}` : '—'}
              />
              <Kpi icon={Package} label="مبلغ کالای پرمبلغ" value={data.totals.topProductName ? formatRial(Math.round(data.totals.topProductAmount)) : '—'} />
            </div>

            <div className="grid gap-5 xl:grid-cols-2">
              <DailyBarChart title="تعداد سفارش هفتگی" description="هر ستون یک هفته است؛ تاریخ شروع هفته" data={weeklyOrders} icon={ShoppingCart} emptyTitle="سفارشی در این بازه نیست" />
              <CategoryBarChart title="تعداد سفارش ماهانه" description="تعداد سفارش در هر ماه" data={monthlyOrders} icon={ShoppingCart} emptyTitle="سفارشی در این بازه نیست" />
            </div>

            <div className="grid gap-5 xl:grid-cols-2">
              <DailyBarChart title="مبلغ هفتگی" description="مبلغ به میلیون ریال" data={weeklyAmount} icon={Wallet} emptyTitle="سفارشی در این بازه نیست" />
              <CategoryBarChart title="مبلغ ماهانه" description="مبلغ به میلیون ریال" data={monthlyAmount} icon={Wallet} emptyTitle="سفارشی در این بازه نیست" />
            </div>

            <div className="grid gap-5 xl:grid-cols-2">
              <DailyBarChart title="وزن هفتگی" description="وزن به کیلوگرم" data={weeklyWeight} icon={Scale} emptyTitle="سفارشی در این بازه نیست" />
              <CategoryBarChart title="وزن ماهانه" description="وزن به کیلوگرم" data={monthlyWeight} icon={Scale} emptyTitle="سفارشی در این بازه نیست" />
            </div>

            <div className="grid gap-5 xl:grid-cols-2">
              <CategoryBarChart title="سفارش‌ها بر اساس وضعیت" description="تعداد سفارش در هر وضعیت" data={statusChart} icon={BarChart3} />
              <CategoryBarChart title="خرید بر اساس گروه کالا" description="مبلغ به میلیون ریال" data={groupChart} icon={Package} emptyTitle="خریدی در این بازه نیست" />
            </div>

            <CategoryBarChart title="کالاهای برتر" description="وزن خریداری‌شده به کیلوگرم" data={productChart} icon={Package} emptyTitle="خریدی در این بازه نیست" />

            <DataTable<ProductRow>
              title="آمار کالاها"
              columns={productColumns}
              data={data.byProduct}
              rowKey={(r) => r.productId}
              searchPlaceholder="نام کالا یا گروه..."
              emptyIcon={Package}
              emptyTitle="کالایی در این بازه خریداری نشده"
            />

            <DataTable<OrderRow>
              title="فهرست سفارش‌ها"
              columns={orderColumns}
              data={data.items}
              rowKey={(o) => o.id}
              hideIndex
              searchPlaceholder="شماره سفارش یا نام کالا..."
              emptyIcon={ShoppingCart}
              emptyTitle="سفارشی با این پارامترها نیست"
              emptyDescription="بازه زمانی یا فیلترها را تغییر دهید."
              onRowClick={(o) => navigate(`/portal/orders/${o.id}`)}
            />
          </>
        )}
      </ReportBody>
    </>
  )
}
