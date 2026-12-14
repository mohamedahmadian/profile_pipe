import { useState, type ReactNode } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Pencil, Plus, Trash2, type LucideIcon } from 'lucide-react'
import { getErrorMessage } from '@/api/client'
import { DataTable, type Column } from '@/components/table/DataTable'
import { Button } from '@/components/ui/Button'
import { ErrorState } from '@/components/ui/ErrorState'
import { IconButton } from '@/components/ui/IconButton'
import { ConfirmDialog } from '@/components/ui/Modal'
import { PageHeader } from '@/components/ui/PageHeader'
import { useAuth } from '@/context/AuthContext'
import { usePagedTable } from '@/hooks/useServerTable'
import type { PageParams, Paged } from '@/types'

export interface CrudFormProps<T> {
  open: boolean
  /** Record being edited, `null` when creating. */
  record: T | null
  onClose: () => void
}

interface CrudPageProps<T extends { id: string }> {
  icon: LucideIcon
  /** Plural title, e.g. "کشورها". */
  title: string
  description: string
  /** Singular label, e.g. "کشور" (used in buttons, dialogs and toasts). */
  entity: string
  /** Permission prefix: `countries` -> countries.create / .update / .delete. */
  permission: string
  /** Define at module level (or memoize) so the table doesn't re-render needlessly. */
  columns: Column<T>[]
  /** Cache key of this list, e.g. `queryKeys.countries`. */
  queryKey: readonly unknown[]
  fetcher: (params: PageParams) => Promise<Paged<T>>
  /** Extra filters sent by `fetcher` (changing them resets the table to page 1). */
  filters?: unknown
  /** Small always-visible controls shown next to the table search box (prefer `filterPanel` for filters). */
  toolbar?: ReactNode
  /** Filter fields shown in the collapsible panel opened by the table's "فیلتر" button. Pass the fields as siblings. */
  filterPanel?: ReactNode
  /** How many filters are applied (badge on the "فیلتر" button). */
  activeFilterCount?: number
  /** Resets every filter; shows "پاک کردن فیلترها" in the panel. */
  onClearFilters?: () => void
  remove: (id: string) => Promise<unknown>
  /** Other lists to refresh after a delete (this page's own list is always refreshed). */
  invalidateOnRemove?: readonly (readonly unknown[])[]
  /** Extra sentence in the delete dialog, e.g. "کشوری که استان دارد قابل حذف نیست.". */
  deleteHint?: string
  /** Name shown in the delete dialog (defaults to `row.name`). */
  rowName?: (row: T) => string
  emptyTitle?: string
  emptyDescription?: string
  /** Extra icon buttons shown before edit / delete in each row. */
  extraRowActions?: (row: T) => ReactNode
  /** Renders the create/edit dialog, usually a `<CrudFormModal>` wrapper. */
  renderForm: (props: CrudFormProps<T>) => ReactNode
}

/**
 * Complete list page of a CRUD entity: header with "add" button, server-paged DataTable with edit / delete row actions,
 * delete confirmation and permission checks (`<permission>.create|update|delete`). Pages only describe columns and the form.
 */
export function CrudPage<T extends { id: string }>({
  icon: Icon,
  title,
  description,
  entity,
  permission,
  columns,
  queryKey,
  fetcher,
  filters,
  toolbar,
  filterPanel,
  activeFilterCount,
  onClearFilters,
  remove,
  invalidateOnRemove = [],
  extraRowActions,
  deleteHint,
  rowName = (row) => String((row as { name?: unknown }).name ?? ''),
  emptyTitle = `هنوز ${entity}ی ثبت نشده است`,
  emptyDescription = `اولین ${entity} را اضافه کنید.`,
  renderForm,
}: CrudPageProps<T>) {
  const { can } = useAuth()
  const queryClient = useQueryClient()
  const {
    query: { isLoading, isError, error, refetch },
    rows,
    server,
  } = usePagedTable<T>({ queryKey, fetcher, filters })
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<T | null>(null)
  const [deleting, setDeleting] = useState<T | null>(null)

  const deleteMutation = useMutation({
    mutationFn: (id: string) => remove(id),
    onSuccess: () => {
      toast.success(`${entity} با موفقیت حذف شد`)
      for (const key of [queryKey, ...invalidateOnRemove]) void queryClient.invalidateQueries({ queryKey: key })
      setDeleting(null)
    },
    onError: (err) => {
      toast.error(getErrorMessage(err))
      setDeleting(null)
    },
  })

  const canCreate = can(`${permission}.create`)
  const canUpdate = can(`${permission}.update`)
  const canDelete = can(`${permission}.delete`)

  const openCreate = () => {
    setEditing(null)
    setFormOpen(true)
  }
  const openEdit = (row: T) => {
    setEditing(row)
    setFormOpen(true)
  }
  const addButton = canCreate && (
    <Button icon={<Plus className="size-4" />} onClick={openCreate}>
      افزودن {entity}
    </Button>
  )

  return (
    <>
      <PageHeader icon={Icon} title={title} description={description} actions={addButton} />

      {isError ? (
        <div className="rounded-2xl border border-line bg-surface shadow-card">
          <ErrorState error={error} onRetry={() => void refetch()} />
        </div>
      ) : (
        <DataTable
          title={`لیست ${title}`}
          columns={columns}
          data={rows}
          server={server}
          loading={isLoading}
          rowKey={(row) => row.id}
          searchPlaceholder={`جستجو در ${title}...`}
          emptyIcon={Icon}
          emptyTitle={emptyTitle}
          emptyDescription={emptyDescription}
          emptyAction={addButton}
          toolbar={toolbar}
          filters={filterPanel}
          activeFilterCount={activeFilterCount}
          onClearFilters={onClearFilters}
          onRowClick={canUpdate ? openEdit : undefined}
          rowActions={
            canUpdate || canDelete || extraRowActions
              ? (row) => (
                  <div className="flex items-center gap-1">
                    {extraRowActions?.(row)}
                    {canUpdate && (
                      <IconButton label={`ویرایش ${entity}`} onClick={() => openEdit(row)}>
                        <Pencil className="size-[18px]" />
                      </IconButton>
                    )}
                    {canDelete && (
                      <IconButton label={`حذف ${entity}`} tone="danger" onClick={() => setDeleting(row)}>
                        <Trash2 className="size-[18px]" />
                      </IconButton>
                    )}
                  </div>
                )
              : undefined
          }
        />
      )}

      {renderForm({ open: formOpen, record: editing, onClose: () => setFormOpen(false) })}

      <ConfirmDialog
        open={Boolean(deleting)}
        title={`حذف ${entity}`}
        message={
          <>
            آیا از حذف {entity} <strong className="text-fg">{deleting && rowName(deleting)}</strong> مطمئن هستید؟
            {deleteHint && ` ${deleteHint}`}
          </>
        }
        loading={deleteMutation.isPending}
        onCancel={() => setDeleting(null)}
        onConfirm={() => deleting && deleteMutation.mutate(deleting.id)}
      />
    </>
  )
}
