import { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { z } from 'zod'
import { toast } from 'sonner'
import { getErrorMessage } from '@/api/client'
import { rolesApi } from '@/api/services'
import { Button } from '@/components/ui/Button'
import { Input, Textarea } from '@/components/ui/Field'
import { Modal } from '@/components/ui/Modal'
import { queryKeys } from '@/hooks/queries'
import { applyServerErrors } from '@/lib/forms'
import type { RoleRecord } from '@/types'

const titleRule = z.string().trim().min(1, 'عنوان نقش الزامی است').max(60, 'حداکثر ۶۰ کاراکتر')
const descRule = z.string().trim().max(250, 'حداکثر ۲۵۰ کاراکتر')

const createSchema = z.object({
  name: z
    .string()
    .trim()
    .regex(/^[a-z][a-z0-9_-]{1,30}$/, 'فقط حروف کوچک انگلیسی، عدد، - و _ (۲ تا ۳۱ کاراکتر)'),
  title: titleRule,
  description: descRule,
})
const editSchema = createSchema.extend({ name: z.string() })

type FormValues = z.infer<typeof createSchema>

interface Props {
  open: boolean
  role: RoleRecord | null
  onClose: () => void
}

export function RoleFormModal({ open, role, onClose }: Props) {
  const isEdit = Boolean(role)
  const queryClient = useQueryClient()

  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(isEdit ? editSchema : createSchema),
    defaultValues: { name: '', title: '', description: '' },
  })

  useEffect(() => {
    if (open) reset(role ? { name: role.name, title: role.title, description: role.description ?? '' } : { name: '', title: '', description: '' })
  }, [open, role, reset])

  const mutation = useMutation({
    mutationFn: (values: FormValues) =>
      role
        ? rolesApi.update(role.id, { title: values.title, description: values.description })
        : rolesApi.create({ name: values.name, title: values.title, description: values.description }),
    onSuccess: () => {
      toast.success(isEdit ? 'نقش با موفقیت ویرایش شد' : 'نقش جدید با موفقیت ایجاد شد')
      void queryClient.invalidateQueries({ queryKey: queryKeys.roles })
      void queryClient.invalidateQueries({ queryKey: queryKeys.dashboard })
      onClose()
    },
    onError: (error) => {
      if (!applyServerErrors(error, setError, ['name', 'title', 'description'])) toast.error(getErrorMessage(error))
      else toast.error('لطفاً خطاهای فرم را بررسی کنید')
    },
  })

  const formId = 'role-form'

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEdit ? 'ویرایش نقش' : 'افزودن نقش جدید'}
      description={isEdit ? 'عنوان و توضیحات نقش را ویرایش کنید.' : 'یک نقش جدید برای مدیریت سطح دسترسی تعریف کنید.'}
      dismissible={!mutation.isPending}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={mutation.isPending}>
            انصراف
          </Button>
          <Button type="submit" form={formId} loading={mutation.isPending}>
            {isEdit ? 'ذخیره تغییرات' : 'ایجاد نقش'}
          </Button>
        </>
      }
    >
      <form id={formId} noValidate onSubmit={handleSubmit((v) => mutation.mutate(v))} className="space-y-4">
        <Input
          label="نام سیستمی (انگلیسی)"
          required
          dir="ltr"
          className="text-start"
          disabled={isEdit}
          hint={isEdit ? 'نام سیستمی پس از ایجاد قابل تغییر نیست' : 'مثال: editor یا accountant'}
          error={errors.name?.message}
          {...register('name')}
        />
        <Input label="عنوان نمایشی" required error={errors.title?.message} {...register('title')} />
        <Textarea label="توضیحات" rows={3} error={errors.description?.message} {...register('description')} />
      </form>
    </Modal>
  )
}
