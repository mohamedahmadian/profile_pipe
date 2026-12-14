import { useCallback, useEffect, useMemo, useState } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import type { ServerTable, SortState } from '@/components/table/DataTable'
import type { PageParams, Paged } from '@/types'

interface Options {
  initialPageSize?: number
  initialSort?: SortState
  /** Any extra filters sent to the API. Changing them sends the table back to page 1. */
  filters?: unknown
}

/** State (page, page size, search, sort) for a DataTable whose data is paged by the server. */
export function useServerTable({ initialPageSize = 10, initialSort = null, filters }: Options = {}) {
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(initialPageSize)
  const [search, setSearch] = useState('')
  const [sort, setSort] = useState<SortState>(initialSort)

  const filterKey = JSON.stringify(filters ?? null)
  useEffect(() => {
    setPage(1)
  }, [filterKey])

  const params = useMemo<PageParams>(
    () => ({ page, pageSize, search: search || undefined, sortBy: sort?.key, sortDir: sort?.dir }),
    [page, pageSize, search, sort],
  )

  const onPageSizeChange = useCallback((size: number) => {
    setPageSize(size)
    setPage(1)
  }, [])
  const onSearchChange = useCallback((value: string) => {
    setSearch(value)
    setPage(1)
  }, [])
  const onSortChange = useCallback((value: SortState) => {
    setSort(value)
    setPage(1)
  }, [])

  const bind = <T,>(extra: { total: number; fetching: boolean; fetchAll?: ServerTable<T>['fetchAll'] }): ServerTable<T> => ({
    page,
    pageSize,
    search,
    sort,
    total: extra.total,
    fetching: extra.fetching,
    fetchAll: extra.fetchAll,
    onPageChange: setPage,
    onPageSizeChange,
    onSearchChange,
    onSortChange,
  })

  return { params, bind }
}

/** Page size used when fetching rows for Excel / PDF / print (matches the API cap). */
export const EXPORT_PAGE_SIZE = 5000

interface PagedTableOptions<T> extends Options {
  /** Cache key prefix, e.g. `queryKeys.users`. */
  queryKey: readonly unknown[]
  /** Calls the API for one page; capture extra filters (status, period...) in the closure and pass them as `filters` too. */
  fetcher: (params: PageParams) => Promise<Paged<T>>
}

/**
 * One-stop hook for server-paged tables: owns the table state, runs the query (keeping the previous page visible
 * while the next one loads) and builds the `server` prop for DataTable, including "export everything".
 */
export function usePagedTable<T>({ queryKey, fetcher, ...options }: PagedTableOptions<T>) {
  const table = useServerTable(options)
  const query = useQuery({
    queryKey: [...queryKey, 'page', table.params, options.filters ?? null],
    queryFn: () => fetcher(table.params),
    placeholderData: keepPreviousData,
    // Table rows (order status, balances...) can change from another panel: always re-check when the page opens.
    staleTime: 0,
    refetchOnMount: 'always',
  })

  const server = table.bind<T>({
    total: query.data?.total ?? 0,
    fetching: query.isFetching,
    fetchAll: async () => {
      const all = await fetcher({ ...table.params, page: 1, pageSize: EXPORT_PAGE_SIZE })
      return { rows: all.items, total: all.total }
    },
  })

  return { query, rows: query.data?.items, server }
}
