import { formatJalaliDateTime } from '@/lib/date'
import { cn } from '@/lib/utils'
import type { OrderEventRecord } from '@/types'

/** Chronological history of the order, newest first. */
export function OrderTimeline({ events }: { events: OrderEventRecord[] }) {
  const items = [...events].reverse()
  if (items.length === 0) return <p className="text-sm text-muted">هنوز رویدادی ثبت نشده است.</p>

  return (
    <ol className="relative space-y-4">
      {items.map((event, index) => (
        <li key={event.id} className="relative flex gap-3">
          {index < items.length - 1 && <span className="absolute start-[7px] top-5 h-[calc(100%+0.25rem)] w-px bg-line" aria-hidden />}
          <span
            className={cn(
              'relative mt-1.5 size-[15px] shrink-0 rounded-full border-2',
              index === 0 ? 'border-primary bg-primary shadow-[0_0_0_4px_rgb(99_102_241/0.15)]' : 'border-line bg-surface',
            )}
            aria-hidden
          />
          <div className="min-w-0 flex-1 pb-0.5">
            <p className="text-sm font-medium leading-6 text-fg">{event.title}</p>
            {event.note && <p className="mt-0.5 text-[13px] leading-6 text-muted">{event.note}</p>}
            <p className="mt-0.5 text-[11px] text-muted">
              {formatJalaliDateTime(event.createdAt)}
              {event.actorName ? ` · ${event.actorName}` : ''}
            </p>
          </div>
        </li>
      ))}
    </ol>
  )
}
