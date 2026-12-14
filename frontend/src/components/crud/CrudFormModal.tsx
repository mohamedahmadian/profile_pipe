import { useEffect, useId, type ReactNode } from 'react'
import { useForm, type DefaultValues, type FieldValues, type Resolver, type UseFormReturn } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import type { ZodType } from 'zod'
import { toast } from 'sonner'
import { getErrorMessage } from '@/api/client'
import { Button } from '@/components/ui/Button'
import { Modal } from '@/components/ui/Modal'
import { applyServerErrors } from '@/lib/forms'

interface CrudFormModalProps<TValues extends FieldValues, TRecord> {
  open: boolean
  onClose: () => void
  /** The record being edited, or `null` when creating. */
  record: TRecord | null
  /** Singular label used in every message, e.g. "کشور" -> "افزودن کشور", "کشور با موفقیت ویرایش شد". */
  entity: string
  /** Zod schema of the form (use the rules in `@/lib/validation`). */
  schema: ZodType<TValues, TValues>
  /** Initial values: `record` is null when creating. Its keys are also the fields server errors are mapped to. */
  getValues: (record: TRecord | null) => TValues
  /** Extra values that `getValues` depends on (e.g. loaded options). The form resets when they change. Keep the length constant. */
  resetDeps?: readonly unknown[]
  /** Calls the API: `record ? api.update(record.id, values) : api.create(values)`. */
  save: (values: TValues, record: TRecord | null) => Promise<unknown>
  /** Query keys to refetch after a successful save (include the page's own key). */
  invalidate: readonly (readonly unknown[])[]
  /** Called with the API result after a successful save (e.g. to select the newly created record). */
  onSaved?: (result: unknown) => void
  /** Layout classes of the `<form>`; defaults to a single column. */
  className?: string
  size?: 'sm' | 'md' | 'lg' | 'xl'
  /** The fields; receives the react-hook-form instance (`register`, `control`, `formState.errors`...). */
  children: (form: UseFormReturn<TValues>) => ReactNode
}

/**
 * Create / edit dialog for a CRUD entity: owns the form, validation, save mutation, toasts, server-side field errors
 * and cache invalidation, so a page only describes its fields.
 */
export function CrudFormModal<TValues extends FieldValues, TRecord>({
  open,
  onClose,
  record,
  entity,
  schema,
  getValues,
  resetDeps = [],
  save,
  invalidate,
  onSaved,
  className = 'space-y-4',
  size,
  children,
}: CrudFormModalProps<TValues, TRecord>) {
  const isEdit = record !== null
  const formId = useId()
  const queryClient = useQueryClient()

  const form = useForm<TValues>({
    resolver: zodResolver(schema) as unknown as Resolver<TValues>,
    defaultValues: getValues(null) as DefaultValues<TValues>,
  })
  const { reset, setError, handleSubmit } = form

  // `getValues` is intentionally not a dependency: callers pass an inline function; use `resetDeps` for external data.
  useEffect(() => {
    if (open) reset(getValues(record) as DefaultValues<TValues>)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, record, reset, ...resetDeps])

  const mutation = useMutation({
    mutationFn: (values: TValues) => save(values, record),
    onSuccess: (result) => {
      toast.success(isEdit ? `${entity} با موفقیت ویرایش شد` : `${entity} جدید با موفقیت ایجاد شد`)
      for (const queryKey of invalidate) void queryClient.invalidateQueries({ queryKey })
      onSaved?.(result)
      onClose()
    },
    onError: (error) => {
      const fields = Object.keys(getValues(record))
      if (applyServerErrors(error, setError, fields)) toast.error('لطفاً خطاهای فرم را بررسی کنید')
      else toast.error(getErrorMessage(error))
    },
  })

  return (
    <Modal
      open={open}
      onClose={onClose}
      size={size}
      title={isEdit ? `ویرایش ${entity}` : `افزودن ${entity}`}
      dismissible={!mutation.isPending}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={mutation.isPending}>
            انصراف
          </Button>
          <Button type="submit" form={formId} loading={mutation.isPending}>
            {isEdit ? 'ذخیره تغییرات' : `ایجاد ${entity}`}
          </Button>
        </>
      }
    >
      <form id={formId} noValidate onSubmit={handleSubmit((values) => mutation.mutate(values))} className={className}>
        {children(form)}
      </form>
    </Modal>
  )
}
