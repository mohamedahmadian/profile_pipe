import { useEffect, useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { z } from 'zod'
import { toast } from 'sonner'
import { ImagePlus, Save, SlidersHorizontal, Trash2, Type, UploadCloud } from 'lucide-react'
import { getErrorMessage } from '@/api/client'
import { filesApi, settingsApi } from '@/api/services'
import { Button } from '@/components/ui/Button'
import { Card, CardHeader } from '@/components/ui/Card'
import { Input } from '@/components/ui/Field'
import { Skeleton } from '@/components/ui/Feedback'
import { PageHeader } from '@/components/ui/PageHeader'
import { useAuth } from '@/context/AuthContext'
import { useSettings } from '@/context/SettingsContext'
import { applyServerErrors } from '@/lib/forms'
import { formatBytes } from '@/lib/utils'

const schema = z.object({
  projectName: z.string().trim().min(1, 'نام پروژه الزامی است').max(60, 'حداکثر ۶۰ کاراکتر'),
  pageTitle: z.string().trim().min(1, 'عنوان صفحه الزامی است').max(100, 'حداکثر ۱۰۰ کاراکتر'),
})
type FormValues = z.infer<typeof schema>

const MAX_LOGO_BYTES = 2 * 1024 * 1024
const ACCEPTED = ['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/svg+xml']

export default function SettingsPage() {
  const { can } = useAuth()
  const { settings, logoSrc, loading } = useSettings()
  const queryClient = useQueryClient()
  const inputRef = useRef<HTMLInputElement>(null)
  const canEdit = can('settings.update')

  const [newLogo, setNewLogo] = useState<File | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [removeLogo, setRemoveLogo] = useState(false)
  const [logoError, setLogoError] = useState<string | null>(null)

  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isDirty },
  } = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: { projectName: '', pageTitle: '' } })

  useEffect(() => {
    reset({ projectName: settings.projectName, pageTitle: settings.pageTitle })
  }, [settings.projectName, settings.pageTitle, reset])

  useEffect(() => {
    if (!newLogo) {
      setPreview(null)
      return
    }
    const url = URL.createObjectURL(newLogo)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [newLogo])

  const onFile = (file: File | undefined) => {
    if (!file) return
    if (!ACCEPTED.includes(file.type)) return setLogoError('فقط تصاویر PNG، JPG، WEBP، GIF یا SVG مجاز است')
    if (file.size > MAX_LOGO_BYTES) return setLogoError('حداکثر حجم لوگو ۲ مگابایت است')
    setLogoError(null)
    setRemoveLogo(false)
    setNewLogo(file)
  }

  const mutation = useMutation({
    mutationFn: async (values: FormValues) => {
      let logoFileId = settings.logoFileId
      if (removeLogo) logoFileId = null
      if (newLogo) logoFileId = (await filesApi.upload(newLogo)).id
      return settingsApi.update({ ...values, logoFileId })
    },
    onSuccess: async () => {
      toast.success('تنظیمات با موفقیت ذخیره شد')
      setNewLogo(null)
      setRemoveLogo(false)
      await queryClient.invalidateQueries({ queryKey: ['settings', 'public'] })
    },
    onError: (error) => {
      if (!applyServerErrors(error, setError, ['projectName', 'pageTitle'])) toast.error(getErrorMessage(error))
      else toast.error('لطفاً خطاهای فرم را بررسی کنید')
    },
  })

  const shownLogo = preview ?? (removeLogo ? null : logoSrc)
  const changed = isDirty || Boolean(newLogo) || removeLogo

  return (
    <>
      <PageHeader icon={SlidersHorizontal} title="تنظیمات سیستم" description="نام پروژه، عنوان صفحه و لوگوی پنل را در این بخش تعیین کنید" />

      {loading ? (
        <Skeleton className="h-96 rounded-2xl" />
      ) : (
        <form noValidate onSubmit={handleSubmit((v) => mutation.mutate(v))} className="grid items-start gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader title="اطلاعات پروژه" description="در سایدبار، صفحه ورود و عنوان تب مرورگر نمایش داده می‌شود" icon={<Type className="size-5" />} />
            <div className="space-y-4 p-5">
              <Input label="نام پروژه" required disabled={!canEdit} error={errors.projectName?.message} {...register('projectName')} />
              <Input
                label="عنوان صفحه (Title)"
                required
                disabled={!canEdit}
                hint="متنی که در تب مرورگر نمایش داده می‌شود"
                error={errors.pageTitle?.message}
                {...register('pageTitle')}
              />
            </div>
          </Card>

          <Card>
            <CardHeader title="لوگوی پروژه" description="تصویر مربعی با زمینه شفاف پیشنهاد می‌شود" icon={<ImagePlus className="size-5" />} />
            <div className="space-y-4 p-5">
              <div className="flex items-center gap-5">
                <div className="flex size-24 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-dashed border-line bg-surface-2">
                  {shownLogo ? (
                    <img src={shownLogo} alt="پیش‌نمایش لوگو" className="size-full object-contain p-2" />
                  ) : (
                    <ImagePlus className="size-8 text-muted" aria-hidden />
                  )}
                </div>
                <div className="min-w-0 space-y-2">
                  <p className="text-[13px] text-muted">
                    {newLogo ? `${newLogo.name} (${formatBytes(newLogo.size)})` : shownLogo ? 'لوگوی فعلی پروژه' : 'لوگویی انتخاب نشده است'}
                  </p>
                  {canEdit && (
                    <div className="flex flex-wrap gap-2">
                      <Button variant="soft" size="sm" icon={<UploadCloud className="size-4" />} onClick={() => inputRef.current?.click()}>
                        انتخاب تصویر
                      </Button>
                      {(shownLogo || newLogo) && (
                        <Button
                          variant="ghost"
                          size="sm"
                          icon={<Trash2 className="size-4" />}
                          onClick={() => {
                            setNewLogo(null)
                            setRemoveLogo(true)
                            if (inputRef.current) inputRef.current.value = ''
                          }}
                        >
                          حذف لوگو
                        </Button>
                      )}
                    </div>
                  )}
                </div>
                <input
                  ref={inputRef}
                  type="file"
                  accept={ACCEPTED.join(',')}
                  className="sr-only"
                  tabIndex={-1}
                  aria-label="انتخاب فایل لوگو"
                  onChange={(e) => onFile(e.target.files?.[0])}
                />
              </div>
              {logoError && (
                <p role="alert" className="text-xs text-danger-fg">
                  {logoError}
                </p>
              )}
              <p className="text-xs text-muted">فرمت‌های مجاز: PNG، JPG، WEBP، GIF، SVG — حداکثر ۲ مگابایت</p>
            </div>
          </Card>

          {canEdit && (
            <div className="flex justify-end lg:col-span-2">
              <Button type="submit" size="lg" icon={<Save className="size-4" />} loading={mutation.isPending} disabled={!changed}>
                ذخیره تنظیمات
              </Button>
            </div>
          )}
        </form>
      )}
    </>
  )
}
