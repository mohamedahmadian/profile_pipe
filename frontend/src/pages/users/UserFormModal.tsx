import { useEffect, useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { z } from 'zod'
import { toast } from 'sonner'
import { Eye, EyeOff } from 'lucide-react'
import { getErrorMessage } from '@/api/client'
import { usersApi } from '@/api/services'
import { Button } from '@/components/ui/Button'
import { Checkbox, Input, Switch } from '@/components/ui/Field'
import { Modal } from '@/components/ui/Modal'
import { useRoles, queryKeys } from '@/hooks/queries'
import { applyServerErrors } from '@/lib/forms'
import { emailRule, passwordRule, PASSWORD_HINT, phoneRule, requiredText, usernameRule } from '@/lib/validation'
import type { UserRecord } from '@/types'

const baseShape = {
  fullName: requiredText('نام و نام خانوادگی'),
  username: usernameRule,
  email: emailRule,
  phone: phoneRule,
  isActive: z.boolean(),
  roleIds: z.array(z.string()),
}

const createSchema = z.object({ ...baseShape, password: passwordRule })
const editSchema = z.object({ ...baseShape, password: z.union([passwordRule, z.literal('')]) })

type FormValues = z.infer<typeof createSchema>

interface Props {
  open: boolean
  user: UserRecord | null
  onClose: () => void
}

export function UserFormModal({ open, user, onClose }: Props) {
  const isEdit = Boolean(user)
  const queryClient = useQueryClient()
  const { data: roles } = useRoles()
  const [showPassword, setShowPassword] = useState(false)

  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(isEdit ? editSchema : createSchema),
    defaultValues: { fullName: '', username: '', email: '', phone: '', password: '', isActive: true, roleIds: [] },
  })

  useEffect(() => {
    if (!open) return
    setShowPassword(false)
    reset(
      user
        ? {
            fullName: user.fullName,
            username: user.username,
            email: user.email,
            phone: user.phone ?? '',
            password: '',
            isActive: user.isActive,
            roleIds: user.roles.map((r) => r.id),
          }
        : { fullName: '', username: '', email: '', phone: '', password: '', isActive: true, roleIds: [] },
    )
  }, [open, user, reset])

  const mutation = useMutation({
    mutationFn: (values: FormValues) => {
      const payload = {
        fullName: values.fullName,
        username: values.username,
        email: values.email,
        phone: values.phone,
        isActive: values.isActive,
        password: values.password || undefined,
        roleIds: values.roleIds,
      }
      return user ? usersApi.update(user.id, payload) : usersApi.create(payload)
    },
    onSuccess: () => {
      toast.success(isEdit ? 'اطلاعات کاربر با موفقیت ویرایش شد' : 'کاربر جدید با موفقیت ایجاد شد')
      void queryClient.invalidateQueries({ queryKey: queryKeys.users })
      void queryClient.invalidateQueries({ queryKey: queryKeys.roles })
      void queryClient.invalidateQueries({ queryKey: queryKeys.dashboard })
      onClose()
    },
    onError: (error) => {
      if (!applyServerErrors(error, setError, ['fullName', 'username', 'email', 'phone', 'password'])) {
        toast.error(getErrorMessage(error))
      } else {
        toast.error('لطفاً خطاهای فرم را بررسی کنید')
      }
    },
  })

  const formId = 'user-form'

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEdit ? 'ویرایش کاربر' : 'افزودن کاربر جدید'}
      description={isEdit ? 'اطلاعات کاربر را ویرایش کنید.' : 'اطلاعات کاربر جدید را وارد کنید.'}
      size="lg"
      dismissible={!mutation.isPending}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={mutation.isPending}>
            انصراف
          </Button>
          <Button type="submit" form={formId} loading={mutation.isPending}>
            {isEdit ? 'ذخیره تغییرات' : 'ایجاد کاربر'}
          </Button>
        </>
      }
    >
      <form id={formId} noValidate onSubmit={handleSubmit((v) => mutation.mutate(v))} className="grid gap-4 sm:grid-cols-2">
        <Input label="نام و نام خانوادگی" required error={errors.fullName?.message} {...register('fullName')} wrapperClassName="sm:col-span-2" />
        <Input label="نام کاربری" required dir="ltr" className="text-start" autoComplete="off" error={errors.username?.message} {...register('username')} />
        <Input label="ایمیل" required type="email" dir="ltr" className="text-start" autoComplete="off" error={errors.email?.message} {...register('email')} />
        <Input label="شماره تماس" type="tel" dir="ltr" className="text-start" error={errors.phone?.message} {...register('phone')} />
        <Input
          label={isEdit ? 'رمز عبور جدید' : 'رمز عبور'}
          required={!isEdit}
          hint={isEdit ? 'برای تغییر ندادن، خالی بگذارید' : PASSWORD_HINT}
          type={showPassword ? 'text' : 'password'}
          dir="ltr"
          className="text-start"
          autoComplete="new-password"
          error={errors.password?.message}
          endAdornment={
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? 'پنهان کردن رمز عبور' : 'نمایش رمز عبور'}
              className="flex size-8 items-center justify-center rounded-lg text-muted hover:bg-primary-soft hover:text-primary"
            >
              {showPassword ? <EyeOff className="size-[18px]" /> : <Eye className="size-[18px]" />}
            </button>
          }
          {...register('password')}
        />

        <div className="flex items-center justify-between rounded-xl border border-line bg-surface-2 px-4 py-3 sm:col-span-2">
          <div>
            <p className="text-sm font-medium text-fg">وضعیت حساب</p>
            <p className="text-xs text-muted">کاربران غیرفعال امکان ورود به سیستم را ندارند</p>
          </div>
          <Controller
            control={control}
            name="isActive"
            render={({ field }) => <Switch checked={field.value} onChange={field.onChange} label="فعال بودن حساب کاربری" />}
          />
        </div>

        {!isEdit && (
          <fieldset className="sm:col-span-2">
            <legend className="mb-2 text-[13px] font-medium text-fg">نقش‌ها</legend>
            <p className="mb-3 text-xs text-muted">اگر نقشی انتخاب نشود، نقش پیش‌فرض «کاربر» اختصاص داده می‌شود.</p>
            <Controller
              control={control}
              name="roleIds"
              render={({ field }) => (
                <div className="grid gap-3 sm:grid-cols-2">
                  {roles?.map((role) => (
                    <Checkbox
                      key={role.id}
                      label={role.title}
                      description={role.description ?? undefined}
                      checked={field.value.includes(role.id)}
                      onChange={(e) =>
                        field.onChange(e.target.checked ? [...field.value, role.id] : field.value.filter((id) => id !== role.id))
                      }
                    />
                  ))}
                </div>
              )}
            />
          </fieldset>
        )}
      </form>
    </Modal>
  )
}
