import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { z } from 'zod'
import { toast } from 'sonner'
import { Send, MessageSquare, CheckCircle2, XCircle } from 'lucide-react'
import { getErrorMessage } from '@/api/client'
import { smsApi } from '@/api/services'
import { Button } from '@/components/ui/Button'
import { Card, CardHeader } from '@/components/ui/Card'
import { Textarea } from '@/components/ui/Field'
import { PageHeader } from '@/components/ui/PageHeader'
import { useAuth } from '@/context/AuthContext'
import { applyServerErrors } from '@/lib/forms'
import type { SmsSendResult } from '@/types'
import { SimulationNotice } from './shared'

const MAX_MESSAGE = 1000

const schema = z.object({
  recipients: z.string().trim().min(1, 'حداقل یک شماره گیرنده وارد کنید'),
  message: z.string().trim().min(1, 'متن پیام الزامی است').max(MAX_MESSAGE, `حداکثر ${MAX_MESSAGE} کاراکتر`),
})
type FormValues = z.infer<typeof schema>

const splitRecipients = (value: string) => value.split(/[\n\r,;،؛]+/).map((v) => v.trim()).filter(Boolean)

export default function SmsSendPage() {
  const { can } = useAuth()
  const queryClient = useQueryClient()
  const [result, setResult] = useState<SmsSendResult | null>(null)

  const {
    register,
    handleSubmit,
    watch,
    reset,
    setError,
    formState: { errors },
  } = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: { recipients: '', message: '' } })

  const recipientCount = splitRecipients(watch('recipients')).length
  const messageLength = watch('message').length

  const mutation = useMutation({
    mutationFn: (v: FormValues) => smsApi.send({ recipients: splitRecipients(v.recipients), message: v.message }),
    onSuccess: (data) => {
      setResult(data)
      void queryClient.invalidateQueries({ queryKey: ['sms', 'logs'] })
      if (data.failed === 0) {
        toast.success(`ارسال برای ${data.total.toLocaleString('fa-IR')} گیرنده ثبت شد`)
        reset()
      } else {
        toast.warning(`${data.failed.toLocaleString('fa-IR')} مورد ناموفق بود`)
      }
    },
    onError: (err) => {
      if (!applyServerErrors(err, setError, ['recipients', 'message'])) toast.error(getErrorMessage(err))
      else toast.error('لطفاً خطاهای فرم را بررسی کنید')
    },
  })

  return (
    <>
      <PageHeader icon={Send} title="ارسال پیامک" description="ارسال پیام به یک یا چند شماره موبایل" />
      <SimulationNotice />

      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="پیام جدید" icon={<MessageSquare className="size-[18px]" />} />
          <form
            noValidate
            onSubmit={handleSubmit((v) => {
              setResult(null)
              mutation.mutate(v)
            })}
            className="space-y-4 p-5"
          >
            <Textarea
              label="شماره‌های گیرنده"
              required
              rows={4}
              dir="ltr"
              className="text-start"
              placeholder={'09121234567\n09351234567'}
              hint={`هر شماره در یک خط (یا جداشده با کاما) — ${recipientCount.toLocaleString('fa-IR')} گیرنده`}
              error={errors.recipients?.message}
              {...register('recipients')}
            />
            <Textarea
              label="متن پیام"
              required
              rows={5}
              hint={`${messageLength.toLocaleString('fa-IR')} / ${MAX_MESSAGE.toLocaleString('fa-IR')} کاراکتر`}
              error={errors.message?.message}
              {...register('message')}
            />
            <div className="flex justify-end">
              <Button type="submit" size="lg" icon={<Send className="size-4" />} loading={mutation.isPending} disabled={!can('sms.send')}>
                ارسال پیامک
              </Button>
            </div>
          </form>
        </Card>

        <Card className="h-fit">
          <CardHeader title="نتیجه آخرین ارسال" />
          <div className="p-5">
            {result ? (
              <div className="space-y-3 text-sm" role="status">
                <p className="flex items-center gap-2 text-success-fg">
                  <CheckCircle2 className="size-4" aria-hidden />
                  موفق / ثبت‌شده: {result.succeeded.toLocaleString('fa-IR')}
                </p>
                <p className="flex items-center gap-2 text-danger-fg">
                  <XCircle className="size-4" aria-hidden />
                  ناموفق: {result.failed.toLocaleString('fa-IR')}
                </p>
                <Link to="/sms/logs" className="inline-block text-primary hover:underline">
                  مشاهده در گزارش پیامک‌ها
                </Link>
              </div>
            ) : (
              <p className="text-sm text-muted">هنوز پیامی ارسال نشده است.</p>
            )}
          </div>
        </Card>
      </div>
    </>
  )
}
