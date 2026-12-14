import { Info } from 'lucide-react'
import { Badge } from '@/components/ui/Feedback'
import type { SmsStatus } from '@/types'

export const SMS_STATUS_LABEL: Record<SmsStatus, string> = {
  LOGGED: 'ثبت شد (بدون ارسال واقعی)',
  SENT: 'ارسال شد',
  FAILED: 'ناموفق',
}

const TONES = { LOGGED: 'info', SENT: 'success', FAILED: 'danger' } as const

export function SmsStatusBadge({ status }: { status: SmsStatus }) {
  return (
    <Badge tone={TONES[status]} dot>
      {SMS_STATUS_LABEL[status]}
    </Badge>
  )
}

/** Reminder shown on every SMS page while only the logging provider exists. */
export function SimulationNotice() {
  return (
    <div role="note" className="mb-5 flex items-start gap-3 rounded-2xl border border-info/30 bg-info-soft px-4 py-3 text-sm text-info-fg">
      <Info className="mt-0.5 size-5 shrink-0" aria-hidden />
      <p className="leading-7">
        ارسال واقعی پیامک هنوز پیاده‌سازی نشده است. در این نسخه هر درخواست ارسال فقط در «گزارش پیامک‌های ارسالی» ثبت می‌شود و پیامکی به
        اپراتور تحویل داده نمی‌شود.
      </p>
    </div>
  )
}
