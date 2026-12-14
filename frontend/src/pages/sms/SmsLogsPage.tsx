import { useMemo, useState } from 'react'
import { MessageSquareText, RefreshCw } from 'lucide-react'
import { smsApi } from '@/api/services'
import { DataTable, type Column } from '@/components/table/DataTable'
import { Button } from '@/components/ui/Button'
import { DateTimeCell } from '@/components/ui/DateTimeCell'
import { ErrorState } from '@/components/ui/ErrorState'
import { Modal } from '@/components/ui/Modal'
import { JalaliDatePicker } from '@/components/ui/JalaliDatePicker'
import { PageHeader } from '@/components/ui/PageHeader'
import { SearchableSelect } from '@/components/ui/SearchableSelect'
import { formatJalaliDateTime } from '@/lib/date'
import { endOfIsoDay, isoDayFromToday, startOfIsoDay } from '@/lib/jalali'
import { usePagedTable } from '@/hooks/useServerTable'
import { cn } from '@/lib/utils'
import type { SmsLogRecord, SmsStatus } from '@/types'
import { SimulationNotice, SMS_STATUS_LABEL, SmsStatusBadge } from './shared'

const STATUS_OPTIONS = (Object.keys(SMS_STATUS_LABEL) as SmsStatus[]).map((value) => ({ value, label: SMS_STATUS_LABEL[value] }))

function DetailRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1 py-2.5 sm:flex-row sm:gap-4">
      <dt className="w-32 shrink-0 text-[13px] text-muted">{label}</dt>
      <dd className="min-w-0 flex-1 break-words text-sm text-fg">{children}</dd>
    </div>
  )
}

function SmsDetailModal({ log, onClose }: { log: SmsLogRecord | null; onClose: () => void }) {
  // Keep the last log while the closing animation plays.
  const [last, setLast] = useState<SmsLogRecord | null>(null)
  if (log && log !== last) setLast(log)
  const shown = log ?? last

  return (
    <Modal open={Boolean(log)} onClose={onClose} title="جزئیات پیامک" size="lg">
      {shown && (
        <dl className="divide-y divide-line">
          <DetailRow label="زمان">
            <DateTimeCell value={shown.createdAt} />
          </DetailRow>
          <DetailRow label="گیرنده">
            <span dir="ltr">{shown.recipient}</span>
          </DetailRow>
          <DetailRow label="متن پیام">
            <p className="whitespace-pre-wrap leading-7">{shown.message}</p>
          </DetailRow>
          <DetailRow label="وضعیت">
            <SmsStatusBadge status={shown.status} />
            {shown.errorMessage && <p className="mt-1.5 text-[13px] text-danger-fg">{shown.errorMessage}</p>}
          </DetailRow>
          <DetailRow label="ارسال‌کننده">
            <span dir="ltr">{shown.username ?? 'سیستم'}</span>
          </DetailRow>
          <DetailRow label="منبع">{shown.source === 'manual' ? 'ارسال دستی' : shown.source}</DetailRow>
          <DetailRow label="شماره فرستنده">
            <span dir="ltr">{shown.sender ?? '—'}</span>
          </DetailRow>
          <DetailRow label="سرویس‌دهنده">
            <span dir="ltr">{shown.provider}</span>
          </DetailRow>
          {shown.providerMessageId && (
            <DetailRow label="شناسه پیام">
              <span dir="ltr">{shown.providerMessageId}</span>
            </DetailRow>
          )}
        </dl>
      )}
    </Modal>
  )
}

export default function SmsLogsPage() {
  const [dateFrom, setDateFrom] = useState(() => isoDayFromToday(-7))
  const [dateTo, setDateTo] = useState('')
  const [status, setStatus] = useState('')
  const [selected, setSelected] = useState<SmsLogRecord | null>(null)
  const activeFilterCount = [dateFrom, dateTo, status].filter(Boolean).length
  const clearFilters = () => {
    setDateFrom('')
    setDateTo('')
    setStatus('')
  }

  const {
    query: { isLoading, isFetching, isError, error, refetch },
    rows: data,
    server,
  } = usePagedTable<SmsLogRecord>({
    queryKey: ['sms', 'logs'],
    fetcher: (p) =>
      smsApi.logs({ ...p, from: dateFrom ? startOfIsoDay(dateFrom) : undefined, to: dateTo ? endOfIsoDay(dateTo) : undefined, status: status || undefined }),
    filters: { dateFrom, dateTo, status },
    initialPageSize: 20,
    initialSort: { key: 'createdAt', dir: 'desc' },
  })

  const columns = useMemo<Column<SmsLogRecord>[]>(
    () => [
      {
        key: 'createdAt',
        header: 'زمان',
        value: (l) => formatJalaliDateTime(l.createdAt),
        sortValue: (l) => new Date(l.createdAt).getTime(),
        cell: (l) => <DateTimeCell value={l.createdAt} />,
      },
      {
        key: 'recipient',
        header: 'گیرنده',
        primary: true,
        value: (l) => l.recipient,
        cell: (l) => (
          <span dir="ltr" className="inline-block font-medium">
            {l.recipient}
          </span>
        ),
      },
      { key: 'message', header: 'متن پیام', value: (l) => l.message, cell: (l) => <span className="line-clamp-2 max-w-sm text-muted">{l.message}</span> },
      { key: 'status', header: 'وضعیت', value: (l) => SMS_STATUS_LABEL[l.status], cell: (l) => <SmsStatusBadge status={l.status} /> },
      { key: 'username', header: 'ارسال‌کننده', value: (l) => l.username ?? 'سیستم', cell: (l) => <span dir="ltr" className="inline-block">{l.username ?? 'سیستم'}</span> },
      { key: 'source', header: 'منبع', value: (l) => (l.source === 'manual' ? 'ارسال دستی' : l.source) },
    ],
    [],
  )

  return (
    <>
      <PageHeader
        icon={MessageSquareText}
        title="گزارش پیامک‌های ارسالی"
        description="تاریخچه همه درخواست‌های ارسال پیامک و وضعیت آن‌ها"
        actions={
          <Button variant="secondary" icon={<RefreshCw className={cn('size-4', isFetching && 'animate-spin')} />} onClick={() => void refetch()} disabled={isFetching}>
            بازخوانی
          </Button>
        }
      />
      <SimulationNotice />

      {isError ? (
        <div className="rounded-2xl border border-line bg-surface shadow-card">
          <ErrorState error={error} onRetry={() => void refetch()} />
        </div>
      ) : (
        <DataTable
          title="گزارش پیامک‌ها"
          columns={columns}
          data={data}
          loading={isLoading}
          rowKey={(l) => l.id}
          onRowClick={setSelected}
          server={server}
          searchPlaceholder="جستجو بر اساس شماره، متن، ارسال‌کننده..."
          emptyIcon={MessageSquareText}
          emptyTitle="پیامکی ثبت نشده است"
          emptyDescription="در بازه و وضعیت انتخاب‌شده هیچ پیامکی وجود ندارد."
          activeFilterCount={activeFilterCount}
          onClearFilters={clearFilters}
          filters={
            <>
              <JalaliDatePicker label="از تاریخ" size="compact" value={dateFrom} max={dateTo || undefined} onChange={setDateFrom} />
              <JalaliDatePicker label="تا تاریخ" size="compact" value={dateTo} min={dateFrom || undefined} onChange={setDateTo} />
              <SearchableSelect label="وضعیت پیامک" size="compact" options={STATUS_OPTIONS} value={status} onChange={setStatus} allLabel="همه وضعیت‌ها" />
            </>
          }
        />
      )}

      <SmsDetailModal log={selected} onClose={() => setSelected(null)} />
    </>
  )
}
