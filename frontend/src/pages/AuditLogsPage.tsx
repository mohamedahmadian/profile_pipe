import { useMemo, useState } from 'react'
import { ClipboardList, Globe, RefreshCw } from 'lucide-react'
import { auditApi } from '@/api/services'
import { DataTable, type Column } from '@/components/table/DataTable'
import { Button } from '@/components/ui/Button'
import { DateTimeCell } from '@/components/ui/DateTimeCell'
import { ErrorState } from '@/components/ui/ErrorState'
import { Badge } from '@/components/ui/Feedback'
import { Modal } from '@/components/ui/Modal'
import { JalaliDatePicker } from '@/components/ui/JalaliDatePicker'
import { PageHeader } from '@/components/ui/PageHeader'
import { SearchableSelect } from '@/components/ui/SearchableSelect'
import { formatJalaliDateTime } from '@/lib/date'
import { endOfIsoDay, isoDayFromToday, startOfIsoDay } from '@/lib/jalali'
import { usePagedTable } from '@/hooks/useServerTable'
import { cn } from '@/lib/utils'
import type { AuditLogRecord } from '@/types'

const STATUSES = [
  { value: 'success', label: 'موفق' },
  { value: 'failed', label: 'ناموفق' },
]

const METHOD_STYLES: Record<string, string> = {
  GET: 'bg-info-soft text-info-fg',
  POST: 'bg-success-soft text-success-fg',
  PUT: 'bg-warning-soft text-warning-fg',
  PATCH: 'bg-warning-soft text-warning-fg',
  DELETE: 'bg-danger-soft text-danger-fg',
}

function MethodBadge({ method }: { method: string }) {
  return (
    <span dir="ltr" className={cn('inline-block rounded px-1.5 py-0.5 text-[10px] font-bold', METHOD_STYLES[method] ?? 'bg-surface-2 text-muted')}>
      {method}
    </span>
  )
}

function DetailRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1 py-2.5 sm:flex-row sm:gap-4">
      <dt className="w-32 shrink-0 text-[13px] text-muted">{label}</dt>
      <dd className="min-w-0 flex-1 break-words text-sm text-fg">{children}</dd>
    </div>
  )
}

function AuditDetailModal({ log, onClose }: { log: AuditLogRecord | null; onClose: () => void }) {
  // Keep the last log while the closing animation plays.
  const [last, setLast] = useState<AuditLogRecord | null>(null)
  if (log && log !== last) setLast(log)
  const shown = log ?? last

  return (
    <Modal open={Boolean(log)} onClose={onClose} title="جزئیات عملیات" description={shown?.title} size="lg">
      {shown && (
        <dl className="divide-y divide-line">
          <DetailRow label="زمان">
            <DateTimeCell value={shown.createdAt} />
          </DetailRow>
          <DetailRow label="کاربر">
            <span dir="ltr">{shown.username ?? '—'}</span>
          </DetailRow>
          <DetailRow label="عملیات">{shown.title}</DetailRow>
          {shown.summary && <DetailRow label="شرح">{shown.summary}</DetailRow>}
          <DetailRow label="وضعیت">
            <Badge tone={shown.success ? 'success' : 'danger'} dot>
              {shown.success ? 'موفق' : 'ناموفق'} ({shown.statusCode.toLocaleString('fa-IR')})
            </Badge>
            {shown.errorMessage && <p className="mt-1.5 text-[13px] text-danger-fg">{shown.errorMessage}</p>}
          </DetailRow>
          <DetailRow label="درخواست">
            <span dir="ltr" className="inline-flex flex-wrap items-center gap-2">
              <MethodBadge method={shown.method} />
              <code className="text-xs text-muted">{shown.path}</code>
            </span>
          </DetailRow>
          <DetailRow label="آدرس IP">
            <span dir="ltr">{shown.ip ?? '—'}</span>
          </DetailRow>
          <DetailRow label="مرورگر">
            <span dir="ltr" className="text-xs text-muted">
              {shown.userAgent ?? '—'}
            </span>
          </DetailRow>
          {shown.details && Object.keys(shown.details).length > 0 && (
            <DetailRow label="اطلاعات ارسالی">
              <pre dir="ltr" className="max-h-64 overflow-auto rounded-xl bg-surface-2 p-3 text-start text-xs leading-6">
                {JSON.stringify(shown.details, null, 2)}
              </pre>
            </DetailRow>
          )}
        </dl>
      )}
    </Modal>
  )
}

export default function AuditLogsPage() {
  const [dateFrom, setDateFrom] = useState(() => isoDayFromToday(-7))
  const [dateTo, setDateTo] = useState('')
  const [status, setStatus] = useState('')
  const [selected, setSelected] = useState<AuditLogRecord | null>(null)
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
  } = usePagedTable<AuditLogRecord>({
    queryKey: ['audit-logs'],
    fetcher: (p) =>
      auditApi.page({
        ...p,
        from: dateFrom ? startOfIsoDay(dateFrom) : undefined,
        to: dateTo ? endOfIsoDay(dateTo) : undefined,
        success: status ? status === 'success' : undefined,
      }),
    filters: { dateFrom, dateTo, status },
    initialPageSize: 20,
    initialSort: { key: 'createdAt', dir: 'desc' },
  })

  const columns = useMemo<Column<AuditLogRecord>[]>(
    () => [
      {
        key: 'createdAt',
        header: 'زمان',
        value: (l) => formatJalaliDateTime(l.createdAt),
        sortValue: (l) => new Date(l.createdAt).getTime(),
        cell: (l) => <DateTimeCell value={l.createdAt} />,
      },
      {
        key: 'username',
        header: 'کاربر',
        primary: true,
        value: (l) => l.username ?? '—',
        cell: (l) => (
          <span dir="ltr" className="inline-block font-medium">
            {l.username ?? '—'}
          </span>
        ),
      },
      { key: 'title', header: 'عملیات', value: (l) => l.title, cell: (l) => <span className="font-medium">{l.title}</span> },
      {
        key: 'summary',
        header: 'شرح',
        value: (l) => l.summary ?? l.errorMessage ?? '',
        cell: (l) => <span className="line-clamp-2 max-w-xs text-muted">{l.summary ?? l.errorMessage ?? '—'}</span>,
      },
      {
        key: 'method',
        header: 'متد',
        value: (l) => l.method,
        cell: (l) => <MethodBadge method={l.method} />,
      },
      {
        key: 'success',
        header: 'وضعیت',
        value: (l) => `${l.success ? 'موفق' : 'ناموفق'} (${l.statusCode})`,
        sortValue: (l) => l.statusCode,
        cell: (l) => (
          <Badge tone={l.success ? 'success' : 'danger'} dot>
            {l.success ? 'موفق' : 'ناموفق'}
          </Badge>
        ),
      },
      {
        key: 'ip',
        header: 'آدرس IP',
        value: (l) => l.ip ?? '',
        cell: (l) => (
          <span dir="ltr" className="inline-block text-xs text-muted">
            {l.ip ?? '—'}
          </span>
        ),
      },
    ],
    [],
  )

  return (
    <>
      <PageHeader
        icon={ClipboardList}
        title="گزارش عملیات (Audit Log)"
        description="تاریخچه همه عملیات ثبت‌شده کاربران شامل ورود و خروج، ایجاد، ویرایش، حذف و تغییر دسترسی‌ها"
        actions={
          <Button variant="secondary" icon={<RefreshCw className={cn('size-4', isFetching && 'animate-spin')} />} onClick={() => void refetch()} disabled={isFetching}>
            بازخوانی
          </Button>
        }
      />

      {isError ? (
        <div className="rounded-2xl border border-line bg-surface shadow-card">
          <ErrorState error={error} onRetry={() => void refetch()} />
        </div>
      ) : (
        <DataTable
          title="گزارش عملیات"
          columns={columns}
          data={data}
          loading={isLoading}
          rowKey={(l) => l.id}
          onRowClick={setSelected}
          server={server}
          searchPlaceholder="جستجو بر اساس کاربر، عملیات، شرح..."
          emptyIcon={Globe}
          emptyTitle="عملیاتی ثبت نشده است"
          emptyDescription="در بازه و وضعیت انتخاب‌شده هیچ عملیاتی وجود ندارد."
          activeFilterCount={activeFilterCount}
          onClearFilters={clearFilters}
          filters={
            <>
              <JalaliDatePicker label="از تاریخ" size="compact" value={dateFrom} max={dateTo || undefined} onChange={setDateFrom} />
              <JalaliDatePicker label="تا تاریخ" size="compact" value={dateTo} min={dateFrom || undefined} onChange={setDateTo} />
              <SearchableSelect label="وضعیت عملیات" size="compact" options={STATUSES} value={status} onChange={setStatus} allLabel="همه وضعیت‌ها" />
            </>
          }
        />
      )}

      <AuditDetailModal log={selected} onClose={() => setSelected(null)} />
    </>
  )
}
