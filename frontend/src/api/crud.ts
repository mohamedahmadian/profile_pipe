import type { PageParams, Paged } from '@/types'
import { http, unwrap } from './client'

/**
 * Standard REST client for a CRUD resource (matches the backend list/create/update/remove endpoints).
 * `TFilters` are the extra query params the list endpoint accepts (e.g. `{ provinceId?: string }`).
 * Add endpoint-specific calls by spreading it: `{ ...createCrudApi<...>('/x'), list: () => ... }`.
 */
export function createCrudApi<TRecord, TPayload, TFilters extends object = object>(path: string) {
  return {
    page: (params: PageParams & TFilters) => unwrap<Paged<TRecord>>(http.get(path, { params })),
    create: (body: TPayload) => unwrap<TRecord>(http.post(path, body)),
    update: (id: string, body: TPayload) => unwrap<TRecord>(http.put(`${path}/${id}`, body)),
    remove: (id: string) => unwrap<null>(http.delete(`${path}/${id}`)),
  }
}
