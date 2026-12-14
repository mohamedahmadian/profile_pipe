import { Check, XCircle } from 'lucide-react'
import { Badge } from '@/components/ui/Feedback'
import { currentStep, ORDER_STEPS, STATUS_META } from '@/lib/orders'
import { cn } from '@/lib/utils'
import type { OrderStatus } from '@/types'

export function OrderStatusBadge({ status, className }: { status: OrderStatus; className?: string }) {
  const meta = STATUS_META[status]
  return (
    <Badge tone={meta.tone} dot className={className}>
      {meta.title}
    </Badge>
  )
}

const fa = (n: number) => n.toLocaleString('fa-IR')

/**
 * Progress of an order through the sales flow. Wide screens show every step; phones show the current step with a
 * segmented progress bar, which is far easier to read on a narrow screen.
 */
export function OrderStepper({ status }: { status: OrderStatus }) {
  const active = currentStep(status)

  if (active === -1) {
    return (
      <div className="flex items-center gap-3 rounded-2xl border border-danger/30 bg-danger-soft px-4 py-3 text-danger-fg">
        <XCircle className="size-5 shrink-0" aria-hidden />
        <p className="text-sm font-medium">این سفارش لغو شده است</p>
      </div>
    )
  }

  const done = active >= ORDER_STEPS.length
  const shown = Math.min(active, ORDER_STEPS.length - 1)

  return (
    <div>
      {/* Phones */}
      <div className="sm:hidden" role="group" aria-label="مراحل سفارش">
        <div className="mb-2.5 flex items-baseline justify-between gap-3">
          <p className="text-sm font-bold text-fg">
            {done ? 'همه مراحل انجام شد' : ORDER_STEPS[shown].title}
          </p>
          <p className="text-xs text-muted">
            {done ? `${fa(ORDER_STEPS.length)} از ${fa(ORDER_STEPS.length)}` : `مرحله ${fa(shown + 1)} از ${fa(ORDER_STEPS.length)}`}
          </p>
        </div>
        <div className="flex gap-1.5" aria-hidden>
          {ORDER_STEPS.map((step, index) => (
            <span
              key={step.title}
              className={cn(
                'h-1.5 flex-1 rounded-full transition-colors',
                index < active ? 'bg-success' : index === active ? 'bg-primary' : 'bg-line',
              )}
            />
          ))}
        </div>
        {!done && <p className="mt-2 text-xs text-muted">{ORDER_STEPS[shown].description}</p>}
      </div>

      {/* Tablets and desktops */}
      <ol className="hidden items-start sm:flex" aria-label="مراحل سفارش">
        {ORDER_STEPS.map((step, index) => {
          const isDone = index < active
          const isCurrent = index === active
          return (
            <li key={step.title} className="relative flex flex-1 flex-col items-center text-center" aria-current={isCurrent ? 'step' : undefined}>
              {index < ORDER_STEPS.length - 1 && (
                <span
                  className={cn('absolute start-1/2 top-4 h-0.5 w-full -translate-y-1/2', index < active ? 'bg-success' : 'bg-line')}
                  aria-hidden
                />
              )}
              <span
                className={cn(
                  'relative z-10 flex size-8 items-center justify-center rounded-full border-2 text-xs font-bold transition',
                  isDone && 'border-success bg-success text-white',
                  isCurrent && 'border-primary bg-primary text-primary-fg shadow-[0_0_0_5px_rgb(99_102_241/0.18)]',
                  !isDone && !isCurrent && 'border-line bg-surface text-muted',
                )}
              >
                {isDone ? <Check className="size-4" strokeWidth={3} aria-hidden /> : fa(index + 1)}
              </span>
              <span className={cn('mt-2 text-[13px] font-bold', isCurrent ? 'text-primary' : isDone ? 'text-fg' : 'text-muted')}>{step.title}</span>
              <span className="mt-0.5 hidden max-w-[9.5rem] text-[11px] leading-5 text-muted lg:block">{step.description}</span>
            </li>
          )
        })}
      </ol>
    </div>
  )
}
