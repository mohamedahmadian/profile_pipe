import { useId, useRef, type ReactNode } from 'react'
import { useForm, type DefaultValues, type FieldValues, type Resolver, type UseFormReturn } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import type { ZodType } from 'zod'
import { toast } from 'sonner'
import { getErrorMessage } from '@/api/client'
import { Button } from '@/components/ui/Button'
import { Modal } from '@/components/ui/Modal'
import { applyServerErrors } from '@/lib/forms'

interface ActionFormModalProps<TValues extends FieldValues, TResult> {
  open: boolean
  onClose: () => void
  title: string
  description?: string
  submitLabel: string
  danger?: boolean
  size?: 'sm' | 'md' | 'lg' | 'xl'
  schema: ZodType<TValues, TValues>
  defaultValues: TValues
  save: (values: TValues) => Promise<TResult>
  successMessage?: string
  onSuccess?: (result: TResult) => void
  /** Query keys to refetch after saving. */
  invalidate?: readonly (readonly unknown[])[]
  /** Optional extra buttons on the start side of the footer. */
  footerStart?: ReactNode
  children: (form: UseFormReturn<TValues>) => ReactNode
}

function Inner<TValues extends FieldValues>({
  schema,
  defaultValues,
  formId,
  onSubmit,
  formRef,
  children,
}: {
  schema: ZodType<TValues, TValues>
  defaultValues: TValues
  formId: string
  onSubmit: (values: TValues) => void
  formRef: { current: UseFormReturn<TValues> | null }
  children: (form: UseFormReturn<TValues>) => ReactNode
}) {
  // Mounted only while the dialog is open, so every opening starts from `defaultValues`.
  const form = useForm<TValues>({
    resolver: zodResolver(schema) as unknown as Resolver<TValues>,
    defaultValues: defaultValues as DefaultValues<TValues>,
  })
  formRef.current = form
  return (
    <form id={formId} noValidate onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
      {children(form)}
    </form>
  )
}

/**
 * Dialog around a small form that performs one action (register a payment, record a weight...). Owns validation,
 * the mutation, toasts, server field errors and cache invalidation.
 */
export function ActionFormModal<TValues extends FieldValues, TResult = unknown>({
  open,
  onClose,
  title,
  description,
  submitLabel,
  danger,
  size,
  schema,
  defaultValues,
  save,
  successMessage,
  onSuccess,
  invalidate = [],
  footerStart,
  children,
}: ActionFormModalProps<TValues, TResult>) {
  const formId = useId()
  const queryClient = useQueryClient()
  const formRef = useRef<UseFormReturn<TValues> | null>(null)

  const mutation = useMutation({
    mutationFn: save,
    onSuccess: (result) => {
      if (successMessage) toast.success(successMessage)
      for (const queryKey of invalidate) void queryClient.invalidateQueries({ queryKey })
      onSuccess?.(result)
      onClose()
    },
    onError: (error) => {
      const form = formRef.current
      if (form && applyServerErrors(error, form.setError, Object.keys(defaultValues))) toast.error('لطفاً خطاهای فرم را بررسی کنید')
      else toast.error(getErrorMessage(error))
    },
  })

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      description={description}
      size={size}
      dismissible={!mutation.isPending}
      footer={
        <>
          {footerStart && <div className="flex flex-1 items-center">{footerStart}</div>}
          <Button variant="secondary" onClick={onClose} disabled={mutation.isPending}>
            انصراف
          </Button>
          <Button type="submit" form={formId} variant={danger ? 'danger' : 'primary'} loading={mutation.isPending}>
            {submitLabel}
          </Button>
        </>
      }
    >
      {open && (
        <Inner schema={schema} defaultValues={defaultValues} formId={formId} formRef={formRef} onSubmit={(values) => mutation.mutate(values)}>
          {children}
        </Inner>
      )}
    </Modal>
  )
}
