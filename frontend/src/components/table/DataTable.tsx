import { useEffect, useId, useMemo, useState, type KeyboardEvent, type ReactNode } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { toast } from 'sonner'
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Download,
  FileSpreadsheet,
  FileText,
  Printer,
  Search,
  SearchX,
  SlidersHorizontal,
  X,
  type LucideIcon,
} from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Dropdown, MenuItem } from '@/components/ui/Dropdown'
import { EmptyState, Skeleton } from '@/components/ui/Feedback'
import { useSettings } from '@/context/SettingsContext'
import { jalaliFileStamp, toJalaliExportText } from '@/lib/date'
import { exportToExcel, exportToPdf, printTable } from '@/lib/export'
import { cn } from '@/lib/utils'

export interface Column<T> {
  key: string
  header: string
  /** Plain value used for search, default sorting and export. */
  value?: (row: T) => string | number | null | undefined
  /** Value used for sorting when it differs from `value` (e.g. a timestamp). */
  sortValue?: (row: T) => string | number | null | undefined
  /** Custom cell rendering; falls back to `value`. */
  cell?: (row: T) => ReactNode
  sortable?: boolean
  /** Server-side tables: the `sortBy` value sent to the API (defaults to `key`). */
  sortKey?: string
  exportable?: boolean
  className?: string
  /** Shown as the card title in the mobile layout. */
  primary?: boolean
}

export type SortState = { key: string; dir: 'asc' | 'desc' } | null

/** Control object for tables whose paging, sorting and searching are done by the API (see `useServerTable`). */
export interface ServerTable<T> {
  page: number
  pageSize: number
  total: number
  search: string
  sort: SortState
  /** True while a refetch is running (previous rows stay visible meanwhile). */
  fetching: boolean
  onPageChange: (page: number) => void
  onPageSizeChange: (size: number) => void
  onSearchChange: (search: string) => void
  onSortChange: (sort: SortState) => void
  /** Loads every row matching the current search/filters (capped by the API) for Excel/PDF/print. */
  fetchAll?: () => Promise<{ rows: T[]; total: number }>
}

interface DataTableProps<T> {
  columns: Column<T>[]
  data: T[] | undefined
  rowKey: (row: T) => string
  loading?: boolean
  /** Used as the heading and file name of exports. */
  title: string
  rowActions?: (row: T) => ReactNode
  /** Makes rows clickable (e.g. to open a details page). */
  onRowClick?: (row: T) => void
  /** Extra toolbar content (e.g. an "add" button). */
  toolbar?: ReactNode
  /**
   * Filter fields (selects, date / amount ranges...). When given, a "فیلتر" button appears in the toolbar and toggles a
   * collapsible panel with these fields above the table (laid out in a responsive grid, so pass the fields as siblings).
   */
  filters?: ReactNode
  /** Number of filters currently applied; shown as a badge on the filter button. */
  activeFilterCount?: number
  /** Shows a "clear filters" button in the panel. */
  onClearFilters?: () => void
  searchPlaceholder?: string
  emptyIcon?: LucideIcon
  emptyTitle?: string
  emptyDescription?: string
  emptyAction?: ReactNode
  initialPageSize?: number
  /** When set, the table shows exactly `data` (one page) and reports paging/sort/search changes to the server. */
  server?: ServerTable<T>
  /** Hides the row-number column (and the number badge on mobile cards). */
  hideIndex?: boolean
}

const PAGE_SIZES = [10, 20, 50, 100]
const fa = (n: number) => n.toLocaleString('fa-IR')

function readValue<T>(col: Column<T>, row: T, forSort = false) {
  const fn = forSort ? (col.sortValue ?? col.value) : col.value
  if (fn) return fn(row)
  return (row as Record<string, unknown>)[col.key] as string | number | null | undefined
}

function compare(a: unknown, b: unknown) {
  if (a === b) return 0
  if (a === null || a === undefined || a === '') return 1
  if (b === null || b === undefined || b === '') return -1
  if (typeof a === 'number' && typeof b === 'number') return a - b
  return String(a).localeCompare(String(b), 'fa', { numeric: true })
}

export function DataTable<T>({
  columns,
  data,
  rowKey,
  loading,
  title,
  rowActions,
  onRowClick,
  toolbar,
  filters,
  activeFilterCount = 0,
  onClearFilters,
  searchPlaceholder = 'جستجو در جدول...',
  emptyIcon,
  emptyTitle = 'موردی یافت نشد',
  emptyDescription = 'هنوز اطلاعاتی در این بخش ثبت نشده است.',
  emptyAction,
  initialPageSize = 10,
  server,
  hideIndex,
}: DataTableProps<T>) {
  const { settings } = useSettings()
  const [search, setSearch] = useState(server?.search ?? '')
  const [clientSort, setClientSort] = useState<SortState>(null)
  const [clientPageSize, setClientPageSize] = useState(initialPageSize)
  const [clientPage, setClientPage] = useState(1)
  const sort = server ? server.sort : clientSort
  const pageSize = server ? server.pageSize : clientPageSize
  const [exporting, setExporting] = useState<'excel' | 'pdf' | 'print' | null>(null)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const filtersId = useId()

  const rows = data ?? []

  const filtered = useMemo(() => {
    // Server mode: rows are already filtered, sorted and sliced by the API.
    if (server) return rows
    const term = search.trim().toLowerCase()
    let result = rows
    if (term) {
      result = rows.filter((row) =>
        columns.some((col) => {
          const v = readValue(col, row)
          return v !== null && v !== undefined && String(v).toLowerCase().includes(term)
        }),
      )
    }
    if (sort) {
      const col = columns.find((c) => c.key === sort.key)
      if (col) {
        const factor = sort.dir === 'asc' ? 1 : -1
        result = [...result].sort((a, b) => factor * compare(readValue(col, a, true), readValue(col, b, true)))
      }
    }
    return result
  }, [rows, search, sort, columns, server])

  const totalCount = server ? server.total : filtered.length
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize))
  const currentPage = server ? server.page : Math.min(clientPage, totalPages)
  const pageRows = server ? rows : filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize)

  useEffect(() => {
    setClientPage(1)
  }, [search, clientPageSize])

  // Debounced search for server tables.
  const onSearchChange = server?.onSearchChange
  const serverSearch = server?.search
  useEffect(() => {
    if (!onSearchChange) return
    const term = search.trim()
    if (term === serverSearch) return
    const timer = window.setTimeout(() => onSearchChange(term), 400)
    return () => window.clearTimeout(timer)
  }, [search, serverSearch, onSearchChange])

  // After deleting the last row of the last page, step back instead of showing an empty page.
  const onPageChange = server?.onPageChange
  useEffect(() => {
    if (server && !loading && !server.fetching && rows.length === 0 && server.total > 0 && server.page > totalPages) {
      onPageChange?.(totalPages)
    }
  }, [server, loading, rows.length, totalPages, onPageChange])

  const setPage = (p: number) => (server ? server.onPageChange(p) : setClientPage(p))
  const setPageSize = (size: number) => (server ? server.onPageSizeChange(size) : setClientPageSize(size))

  const sortKeyOf = (col: Column<T>) => col.sortKey ?? col.key

  const toggleSort = (col: Column<T>) => {
    const key = sortKeyOf(col)
    const next: SortState = sort?.key !== key ? { key, dir: 'asc' } : sort.dir === 'asc' ? { key, dir: 'desc' } : null
    if (server) server.onSortChange(next)
    else setClientSort(next)
  }

  const exportColumns = columns.filter((c) => c.exportable !== false)

  const buildExport = (source: T[]) => ({
    title,
    fileName: `${title}-${jalaliFileStamp()}`,
    subtitle: settings.projectName,
    headers: exportColumns.map((c) => c.header),
    rows: source.map((row) =>
      exportColumns.map((c) => {
        return toJalaliExportText(readValue(c, row))
      }),
    ),
  })

  const runExport = async (kind: 'excel' | 'pdf' | 'print') => {
    if (totalCount === 0) {
      toast.warning('داده‌ای برای خروجی گرفتن وجود ندارد')
      return
    }
    setExporting(kind)
    try {
      let source = filtered
      if (server?.fetchAll) {
        const all = await server.fetchAll()
        source = all.rows
        if (all.total > all.rows.length) {
          toast.warning(`فقط ${fa(all.rows.length)} مورد اول از ${fa(all.total)} مورد در خروجی قرار گرفت`)
        }
      }
      const payload = buildExport(source)
      if (kind === 'excel') await exportToExcel(payload)
      else if (kind === 'pdf') await exportToPdf(payload)
      else await printTable(payload)
      if (kind !== 'print') toast.success(kind === 'excel' ? 'فایل اکسل با موفقیت ایجاد شد' : 'فایل PDF با موفقیت ایجاد شد')
    } catch (error) {
      console.error(error)
      toast.error('خطا در ایجاد خروجی. لطفاً دوباره تلاش کنید')
    } finally {
      setExporting(null)
    }
  }

  const rowClickProps = (row: T) =>
    onRowClick
      ? {
          tabIndex: 0,
          onClick: () => onRowClick(row),
          onKeyDown: (e: KeyboardEvent<HTMLElement>) => {
            if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
              e.preventDefault()
              onRowClick(row)
            }
          },
        }
      : {}

  const primaryCol = columns.find((c) => c.primary) ?? columns[0]
  const secondaryCols = columns.filter((c) => c !== primaryCol)
  const isEmpty = !loading && totalCount === 0
  const hasSearch = search.trim().length > 0
  const colSpan = columns.length + (rowActions ? 1 : 0)

  const firstItem = totalCount === 0 ? 0 : (currentPage - 1) * pageSize + 1
  const lastItem = Math.min(currentPage * pageSize, totalCount)

  return (
    <div aria-busy={server?.fetching || undefined} className="overflow-hidden rounded-2xl border border-line bg-surface shadow-card">
      {/* Toolbar */}
      <div className="flex flex-col gap-3 border-b border-line p-3 sm:flex-row sm:items-center sm:p-4">
        <div className="relative min-w-0 flex-1 sm:max-w-sm">
          <Search className="pointer-events-none absolute inset-y-0 start-3 my-auto size-4 text-muted" aria-hidden />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={searchPlaceholder}
            aria-label="جستجو در جدول"
            className="h-10 w-full rounded-xl border border-line bg-surface-2 ps-9 pe-9 text-sm text-fg placeholder:text-muted/70 transition focus:border-primary focus:bg-surface focus:outline-none focus:ring-4 focus:ring-primary/15 [&::-webkit-search-cancel-button]:hidden"
          />
          {hasSearch && (
            <button
              type="button"
              onClick={() => setSearch('')}
              aria-label="پاک کردن جستجو"
              className="absolute inset-y-0 end-2 my-auto flex size-6 items-center justify-center rounded-md text-muted hover:bg-primary-soft hover:text-primary"
            >
              <X className="size-3.5" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:ms-auto">
          {filters && (
            <Button
              variant={filtersOpen || activeFilterCount > 0 ? 'soft' : 'secondary'}
              icon={<SlidersHorizontal className="size-4" />}
              aria-expanded={filtersOpen}
              aria-controls={filtersId}
              onClick={() => setFiltersOpen((v) => !v)}
            >
              فیلتر
              {activeFilterCount > 0 && (
                <span className="flex size-5 items-center justify-center rounded-full bg-primary text-[11px] font-bold text-white">
                  {fa(activeFilterCount)}
                </span>
              )}
            </Button>
          )}
          {toolbar}
        </div>
      </div>

      {/* Collapsible filter panel */}
      <AnimatePresence initial={false}>
        {filters && filtersOpen && (
          <motion.div
            id={filtersId}
            key="filters"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden border-b border-line bg-surface-2/50"
          >
            <div className="space-y-3 p-3 sm:p-4">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">{filters}</div>
              {onClearFilters && (
                <div className="flex justify-end">
                  <Button variant="ghost" size="sm" icon={<X className="size-3.5" />} onClick={onClearFilters} disabled={activeFilterCount === 0}>
                    پاک کردن فیلترها
                  </Button>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Desktop table */}
      <div className={cn('hidden overflow-x-auto transition-opacity xl:block', server?.fetching && 'opacity-60')}>
        <table className="w-full min-w-max border-collapse text-sm">
          <thead>
            <tr className="bg-surface-2 text-xs text-muted">
              {!hideIndex && (
                <th scope="col" className="w-14 px-4 py-3 text-start font-semibold">
                  #
                </th>
              )}
              {columns.map((col) => {
                const sortable = col.sortable !== false
                const active = sort?.key === sortKeyOf(col)
                return (
                  <th
                    key={col.key}
                    scope="col"
                    aria-sort={active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : undefined}
                    className={cn('px-4 py-3 text-start font-semibold', col.className)}
                  >
                    {sortable ? (
                      <button
                        type="button"
                        onClick={() => toggleSort(col)}
                        className={cn(
                          '-mx-2 inline-flex items-center gap-1.5 rounded-lg px-2 py-1 transition hover:bg-primary-soft hover:text-primary',
                          active && 'text-primary',
                        )}
                      >
                        {col.header}
                        {active ? (
                          sort.dir === 'asc' ? <ArrowUp className="size-3.5" /> : <ArrowDown className="size-3.5" />
                        ) : (
                          <ArrowUpDown className="size-3.5 opacity-40" />
                        )}
                      </button>
                    ) : (
                      col.header
                    )}
                  </th>
                )
              })}
              {rowActions && (
                <th scope="col" className="w-px whitespace-nowrap px-4 py-3 text-start font-semibold">
                  عملیات
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {loading
              ? Array.from({ length: 6 }).map((_, i) => (
                  <tr key={i} className="border-t border-line" aria-hidden>
                    {Array.from({ length: colSpan + (hideIndex ? 0 : 1) }).map((__, j) => (
                      <td key={j} className="px-4 py-4">
                        <Skeleton className="h-4 w-full max-w-40" />
                      </td>
                    ))}
                  </tr>
                ))
              : pageRows.map((row, index) => (
                  <motion.tr
                    key={rowKey(row)}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.22, delay: Math.min(index, 12) * 0.02 }}
                    {...rowClickProps(row)}
                    className={cn('border-t border-line transition-colors hover:bg-primary-soft/40', onRowClick && 'cursor-pointer focus-visible:bg-primary-soft/60')}
                  >
                    {!hideIndex && <td className="px-4 py-3 text-xs text-muted">{fa((currentPage - 1) * pageSize + index + 1)}</td>}
                    {columns.map((col) => (
                      <td key={col.key} className={cn('px-4 py-3 align-middle text-fg', col.className)}>
                        {col.cell ? col.cell(row) : (readValue(col, row) ?? '—')}
                      </td>
                    ))}
                    {rowActions && (
                      <td className="cursor-default whitespace-nowrap px-4 py-2" onClick={(e) => e.stopPropagation()}>
                        {rowActions(row)}
                      </td>
                    )}
                  </motion.tr>
                ))}
          </tbody>
        </table>
      </div>

      {/* Mobile cards */}
      <div className={cn('transition-opacity xl:hidden', server?.fetching && 'opacity-60')}>
        {loading ? (
          <div className="grid gap-3 p-3 sm:grid-cols-2" aria-hidden>
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-32 rounded-2xl" />
            ))}
          </div>
        ) : (
          <ul className="grid gap-3 p-3 sm:grid-cols-2">
            <AnimatePresence initial={false}>
              {pageRows.map((row, index) => (
                <motion.li
                  key={rowKey(row)}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.22, delay: Math.min(index, 8) * 0.03 }}
                  {...rowClickProps(row)}
                  className={cn(
                    'rounded-2xl border border-line bg-surface-2/60 p-4 transition-colors',
                    onRowClick && 'cursor-pointer hover:border-primary/40 hover:bg-primary-soft/40',
                  )}
                >
                  <div className="mb-3 flex items-start justify-between gap-3 border-b border-line/70 pb-3">
                    <div className="min-w-0 font-bold text-fg">
                      {primaryCol.cell ? primaryCol.cell(row) : (readValue(primaryCol, row) ?? '—')}
                    </div>
                    {!hideIndex && (
                      <span className="shrink-0 rounded-full bg-primary-soft px-2 py-0.5 text-[11px] font-medium text-primary">
                        {fa((currentPage - 1) * pageSize + index + 1)}
                      </span>
                    )}
                  </div>
                  <dl className="space-y-2">
                    {secondaryCols.map((col) => (
                      <div key={col.key} className="flex items-start justify-between gap-4 text-[13px]">
                        <dt className="shrink-0 text-muted">{col.header}</dt>
                        <dd className="min-w-0 text-end text-fg">{col.cell ? col.cell(row) : (readValue(col, row) ?? '—')}</dd>
                      </div>
                    ))}
                  </dl>
                  {rowActions && (
                    <div className="mt-3 flex cursor-default justify-end gap-1.5 border-t border-line/70 pt-3" onClick={(e) => e.stopPropagation()}>
                      {rowActions(row)}
                    </div>
                  )}
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        )}
      </div>

      {isEmpty && (
        <EmptyState
          icon={hasSearch ? SearchX : emptyIcon}
          title={hasSearch ? 'نتیجه‌ای یافت نشد' : emptyTitle}
          description={hasSearch ? `برای «${search}» موردی پیدا نشد. عبارت دیگری را جستجو کنید.` : emptyDescription}
          action={
            hasSearch ? (
              <Button variant="soft" onClick={() => setSearch('')}>
                پاک کردن جستجو
              </Button>
            ) : (
              emptyAction
            )
          }
        />
      )}

      {/* Footer / pagination */}
      {!loading && totalCount > 0 && (
        <div className="grid items-center gap-3 border-t border-line px-4 py-3 text-xs text-muted sm:grid-cols-[1fr_auto_1fr]">
          <div className="flex flex-wrap items-center justify-center gap-3 sm:justify-start">
            <span>
              نمایش {fa(firstItem)} تا {fa(lastItem)} از {fa(totalCount)} مورد
              {!server && hasSearch && rows.length !== filtered.length && ` (فیلترشده از ${fa(rows.length)})`}
            </span>
            <label className="flex items-center gap-2">
              <span>تعداد در صفحه</span>
              <select
                value={pageSize}
                onChange={(e) => setPageSize(Number(e.target.value))}
                className="h-8 rounded-lg border border-line bg-surface px-2 text-xs text-fg focus:border-primary focus:outline-none"
              >
                {PAGE_SIZES.map((size) => (
                  <option key={size} value={size}>
                    {fa(size)}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="flex justify-center">
            <Pagination page={currentPage} totalPages={totalPages} onChange={setPage} />
          </div>
          <div className="flex justify-center sm:justify-end">
            <Dropdown
              anchor="left"
              placement="top"
              label="خروجی"
              trigger={({ triggerProps }) => (
                <Button variant="secondary" size="sm" icon={<Download className="size-4" />} loading={exporting !== null} {...triggerProps}>
                  خروجی
                </Button>
              )}
            >
              {({ close }) => (
                <>
                  <MenuItem
                    icon={<FileSpreadsheet className="size-4 text-success" />}
                    onClick={() => {
                      close()
                      void runExport('excel')
                    }}
                  >
                    خروجی اکسل (XLSX)
                  </MenuItem>
                  <MenuItem
                    icon={<FileText className="size-4 text-danger" />}
                    onClick={() => {
                      close()
                      void runExport('pdf')
                    }}
                  >
                    خروجی PDF
                  </MenuItem>
                  <MenuItem
                    icon={<Printer className="size-4 text-info" />}
                    onClick={() => {
                      close()
                      void runExport('print')
                    }}
                  >
                    چاپ جدول
                  </MenuItem>
                </>
              )}
            </Dropdown>
          </div>
        </div>
      )}
    </div>
  )
}

function Pagination({ page, totalPages, onChange }: { page: number; totalPages: number; onChange: (page: number) => void }) {
  if (totalPages <= 1) return null

  const pages: (number | 'gap')[] = []
  const add = (p: number) => pages.push(p)
  const windowStart = Math.max(2, page - 1)
  const windowEnd = Math.min(totalPages - 1, page + 1)
  add(1)
  if (windowStart > 2) pages.push('gap')
  for (let p = windowStart; p <= windowEnd; p++) add(p)
  if (windowEnd < totalPages - 1) pages.push('gap')
  if (totalPages > 1) add(totalPages)

  const nav = 'flex size-8 items-center justify-center rounded-lg border border-line text-fg transition hover:border-primary hover:text-primary disabled:pointer-events-none disabled:opacity-40'

  return (
    <nav aria-label="صفحه‌بندی" className="flex items-center gap-1">
      <button type="button" className={cn(nav, 'hidden sm:flex')} onClick={() => onChange(1)} disabled={page === 1} aria-label="صفحه اول">
        <ChevronsRight className="size-4" />
      </button>
      <button type="button" className={nav} onClick={() => onChange(page - 1)} disabled={page === 1} aria-label="صفحه قبل">
        <ChevronRight className="size-4" />
      </button>
      {pages.map((p, i) =>
        p === 'gap' ? (
          <span key={`gap-${i}`} className="px-1 text-muted">
            …
          </span>
        ) : (
          <button
            key={p}
            type="button"
            onClick={() => onChange(p)}
            aria-label={`صفحه ${p}`}
            aria-current={p === page ? 'page' : undefined}
            className={cn(
              'flex size-8 items-center justify-center rounded-lg border text-xs font-medium transition',
              p === page
                ? 'border-transparent bg-brand-gradient text-white shadow-[0_6px_14px_-6px_rgb(99_102_241/0.9)]'
                : 'border-line text-fg hover:border-primary hover:text-primary',
            )}
          >
            {fa(p)}
          </button>
        ),
      )}
      <button type="button" className={nav} onClick={() => onChange(page + 1)} disabled={page === totalPages} aria-label="صفحه بعد">
        <ChevronLeft className="size-4" />
      </button>
      <button type="button" className={cn(nav, 'hidden sm:flex')} onClick={() => onChange(totalPages)} disabled={page === totalPages} aria-label="صفحه آخر">
        <ChevronsLeft className="size-4" />
      </button>
    </nav>
  )
}
