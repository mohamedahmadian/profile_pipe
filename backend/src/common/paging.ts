/** Hard cap; the UI pages with <= 100 rows and uses the cap only to fetch rows for exports. */
export const MAX_PAGE_SIZE = 5000
export const DEFAULT_PAGE_SIZE = 20

export type SortDir = 'asc' | 'desc'
export type RawQuery = Record<string, unknown>

export interface PageQuery {
  page: number
  pageSize: number
  skip: number
  search: string
  sortBy: string | null
  sortDir: SortDir
}

export interface Paged<T> {
  items: T[]
  page: number
  pageSize: number
  total: number
  totalPages: number
}

/** Returns a query-string value as a string (the first one when it is repeated). */
export function queryString(query: RawQuery, key: string): string | null {
  const value = query[key]
  if (Array.isArray(value)) return typeof value[0] === 'string' ? value[0] : null
  return typeof value === 'string' ? value : null
}

/** True when the client asked for a paged response (`?page=` or `?pageSize=`). */
export function wantsPaging(query: RawQuery) {
  return Object.hasOwn(query, 'page') || Object.hasOwn(query, 'pageSize')
}

/** Comma-separated `ids` query (max 500). `null` when the param is absent. */
export function queryIds(query: RawQuery): string[] | null {
  if (!Object.hasOwn(query, 'ids')) return null
  const raw = queryString(query, 'ids') ?? ''
  return [...new Set(raw.split(',').map((id) => id.trim()).filter(Boolean))].slice(0, 500)
}

/**
 * Reads the standard list query string:
 * `page` (1-based), `pageSize`, `search`, `sortBy`, `sortDir` (asc | desc).
 */
export function parsePageQuery(query: RawQuery): PageQuery {
  const pageSize = Math.min(
    Math.max(Math.floor(Number(queryString(query, 'pageSize'))) || DEFAULT_PAGE_SIZE, 1),
    MAX_PAGE_SIZE,
  )
  const page = Math.max(Math.floor(Number(queryString(query, 'page'))) || 1, 1)
  return {
    page,
    pageSize,
    skip: (page - 1) * pageSize,
    search: (queryString(query, 'search') ?? '').trim().slice(0, 100),
    sortBy: queryString(query, 'sortBy'),
    sortDir: queryString(query, 'sortDir') === 'desc' ? 'desc' : 'asc',
  }
}

export function toPaged<T>(items: T[], total: number, query: PageQuery): Paged<T> {
  return {
    items,
    page: query.page,
    pageSize: query.pageSize,
    total,
    totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
  }
}

/**
 * Picks the Prisma `orderBy` for the requested sort column. Only keys present in `allowed` are honoured,
 * anything else falls back to `fallback`. `tieBreaker` is appended so pages never overlap when values tie.
 */
export function resolveOrderBy<T extends object>(
  query: PageQuery,
  allowed: Record<string, (dir: SortDir) => T>,
  fallback: T,
  tieBreaker: T,
): T[] {
  const build =
    query.sortBy && Object.prototype.hasOwnProperty.call(allowed, query.sortBy) ? allowed[query.sortBy] : undefined
  return [build ? build(query.sortDir) : fallback, tieBreaker]
}

/** Parses a non-negative integer query value (e.g. an amount in rial); returns null when absent or invalid. */
export function queryAmount(query: RawQuery, key: string): number | null {
  const value = queryString(query, key)
  if (!value || !/^\d{1,15}$/.test(value)) return null
  return Number(value)
}

/** Parses an ISO date query value; returns null when absent or invalid. */
export function queryDate(query: RawQuery, key: string): Date | null {
  const value = queryString(query, key)
  if (!value || Number.isNaN(Date.parse(value))) return null
  return new Date(value)
}
