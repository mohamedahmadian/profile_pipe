import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Controller, type Control, type FieldValues, type Path } from 'react-hook-form'
import { AnimatePresence, motion } from 'framer-motion'
import { CalendarDays, ChevronLeft, ChevronRight, X } from 'lucide-react'
import {
  formatJalaliIsoDay,
  JALALI_MONTHS,
  JALALI_WEEKDAYS,
  jalaliFirstWeekday,
  jalaliMonthDays,
  parseIsoDay,
  toIsoDay,
  toJalali,
} from '@/lib/jalali'
import { cn } from '@/lib/utils'
import { controlBase, controlState, FieldShell } from './Field'

const PANEL_WIDTH = 296
const PANEL_HEIGHT = 372

const fa = (n: number) => n.toLocaleString('fa-IR', { useGrouping: false })

interface JalaliDatePickerProps {
  /** ISO day (`YYYY-MM-DD`, Gregorian) or an empty string. The picker only displays it as Jalali. */
  value: string
  onChange: (value: string) => void
  /** Earliest / latest selectable ISO day. */
  min?: string
  max?: string
  label?: string
  error?: string
  hint?: string
  required?: boolean
  disabled?: boolean
  id?: string
  placeholder?: string
  /** `field` matches form inputs; `compact` matches toolbar filters. */
  size?: 'field' | 'compact'
  wrapperClassName?: string
  ariaLabel?: string
  onBlur?: () => void
}

/**
 * Date field with a fully Jalali calendar (Saturday-first weeks, Persian month names and digits). Use it for every date
 * input; never `<input type="date">`. The value is an ISO day string so it can go straight to the API
 * (see `startOfIsoDay` / `endOfIsoDay` in `lib/jalali.ts` for range filters).
 */
export function JalaliDatePicker({
  value,
  onChange,
  min,
  max,
  label,
  error,
  hint,
  required,
  disabled,
  id,
  placeholder = 'انتخاب تاریخ',
  size = 'field',
  wrapperClassName,
  ariaLabel,
  onBlur,
}: JalaliDatePickerProps) {
  const autoId = useId()
  const fieldId = id ?? autoId
  const triggerRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const [view, setView] = useState({ year: 0, month: 1 })
  const [pos, setPos] = useState<{ left: number; top?: number; bottom?: number } | null>(null)

  const todayIso = toIsoDay(new Date())
  const todayYear = toJalali(new Date()).year
  const selected = parseIsoDay(value)

  const close = useCallback((refocus = true) => {
    setOpen(false)
    if (refocus) triggerRef.current?.focus()
  }, [])

  const openPanel = () => {
    if (disabled) return
    const base = toJalali(selected ?? new Date())
    setView({ year: base.year, month: base.month })
    setOpen(true)
  }

  const place = useCallback(() => {
    const rect = triggerRef.current?.getBoundingClientRect()
    if (!rect) return
    // Right edge of the panel lines up with the field (RTL), kept inside the window.
    const left = Math.min(Math.max(8, rect.right - PANEL_WIDTH), Math.max(8, window.innerWidth - PANEL_WIDTH - 8))
    const below = window.innerHeight - rect.bottom
    const openUp = below < PANEL_HEIGHT && rect.top > below
    setPos(openUp ? { left, bottom: window.innerHeight - rect.top + 6 } : { left, top: rect.bottom + 6 })
  }, [])

  useLayoutEffect(() => {
    if (open) place()
  }, [open, place])

  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: MouseEvent | TouchEvent) => {
      const target = event.target as Node
      if (triggerRef.current?.contains(target) || panelRef.current?.contains(target)) return
      close(false)
      onBlur?.()
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        // Keep dialogs open: only the calendar closes.
        event.stopPropagation()
        close()
      }
    }
    const onScroll = (event: Event) => {
      if (panelRef.current?.contains(event.target as Node)) return
      place()
    }
    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('touchstart', onPointerDown)
    document.addEventListener('keydown', onKey, true)
    window.addEventListener('resize', place)
    window.addEventListener('scroll', onScroll, true)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('touchstart', onPointerDown)
      document.removeEventListener('keydown', onKey, true)
      window.removeEventListener('resize', place)
      window.removeEventListener('scroll', onScroll, true)
    }
  }, [open, close, place, onBlur])

  const days = useMemo(() => (open ? jalaliMonthDays(view.year, view.month) : []), [open, view.year, view.month])
  const leading = open ? jalaliFirstWeekday(view.year, view.month) : 0

  const years = useMemo(() => {
    const start = Math.min(todayYear - 25, view.year)
    const end = Math.max(todayYear + 5, view.year)
    return Array.from({ length: end - start + 1 }, (_, i) => start + i)
  }, [todayYear, view.year])

  const isDisabled = (iso: string) => Boolean((min && iso < min) || (max && iso > max))

  const shiftMonth = (delta: number) =>
    setView((v) => {
      const index = v.year * 12 + (v.month - 1) + delta
      return { year: Math.floor(index / 12), month: (index % 12) + 1 }
    })

  const choose = (iso: string) => {
    if (isDisabled(iso)) return
    onChange(iso)
    close()
  }

  const text = formatJalaliIsoDay(value)
  const navButton =
    'flex size-8 items-center justify-center rounded-lg text-muted transition hover:bg-primary-soft hover:text-primary focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/20'
  const headerSelect =
    'h-8 rounded-lg border border-line bg-surface px-2 text-[13px] font-medium text-fg focus:border-primary focus:outline-none focus:ring-4 focus:ring-primary/15'

  return (
    <FieldShell id={fieldId} label={label} error={error} hint={hint} required={required} className={wrapperClassName}>
      <div className="relative">
        <button
          ref={triggerRef}
          id={fieldId}
          type="button"
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-label={ariaLabel}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${fieldId}-error` : hint ? `${fieldId}-hint` : undefined}
          disabled={disabled}
          onClick={() => (open ? close() : openPanel())}
          onBlur={() => {
            if (!open) onBlur?.()
          }}
          className={cn(
            controlBase,
            controlState(error),
            'flex items-center justify-between gap-2 text-start',
            size === 'field' ? 'h-11' : 'h-10',
            value && !disabled && 'pe-16',
          )}
        >
          <span className={cn('truncate tabular-nums', !text && 'text-muted/70')}>{text || placeholder}</span>
          <CalendarDays className="size-4 shrink-0 text-muted" aria-hidden />
        </button>
        {value && !disabled && (
          <button
            type="button"
            aria-label="پاک کردن تاریخ"
            onClick={() => {
              onChange('')
              onBlur?.()
            }}
            className="absolute inset-y-0 end-9 my-auto flex size-6 items-center justify-center rounded-md text-muted transition hover:bg-primary-soft hover:text-primary"
          >
            <X className="size-3.5" />
          </button>
        )}
      </div>

      {createPortal(
        <AnimatePresence>
          {open && pos && (
            <motion.div
              ref={panelRef}
              role="dialog"
              aria-label="انتخاب تاریخ"
              dir="rtl"
              style={{ left: pos.left, top: pos.top, bottom: pos.bottom, width: PANEL_WIDTH }}
              className="fixed z-[90] overflow-hidden rounded-2xl border border-line bg-surface p-3 shadow-pop"
              initial={{ opacity: 0, y: pos.bottom !== undefined ? 6 : -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.12 }}
            >
              <div className="mb-2 flex items-center justify-between gap-2">
                <button type="button" className={navButton} onClick={() => shiftMonth(-1)} aria-label="ماه قبل">
                  <ChevronRight className="size-4" />
                </button>
                <div className="flex items-center gap-1.5">
                  <select
                    value={view.month}
                    onChange={(e) => setView((v) => ({ ...v, month: Number(e.target.value) }))}
                    aria-label="ماه"
                    className={headerSelect}
                  >
                    {JALALI_MONTHS.map((name, index) => (
                      <option key={name} value={index + 1}>
                        {name}
                      </option>
                    ))}
                  </select>
                  <select
                    value={view.year}
                    onChange={(e) => setView((v) => ({ ...v, year: Number(e.target.value) }))}
                    aria-label="سال"
                    className={headerSelect}
                  >
                    {years.map((year) => (
                      <option key={year} value={year}>
                        {fa(year)}
                      </option>
                    ))}
                  </select>
                </div>
                <button type="button" className={navButton} onClick={() => shiftMonth(1)} aria-label="ماه بعد">
                  <ChevronLeft className="size-4" />
                </button>
              </div>

              <div className="grid grid-cols-7 gap-y-1 text-center" role="group" aria-label={`${JALALI_MONTHS[view.month - 1]} ${fa(view.year)}`}>
                {JALALI_WEEKDAYS.map((name, index) => (
                  <span key={name} className={cn('py-1 text-xs font-medium', index === 6 ? 'text-danger-fg' : 'text-muted')}>
                    {name}
                  </span>
                ))}
                {Array.from({ length: leading }).map((_, i) => (
                  <span key={`blank-${i}`} aria-hidden />
                ))}
                {days.map(({ day, iso }, index) => {
                  const isSelected = iso === value
                  const off = isDisabled(iso)
                  return (
                    <button
                      key={iso}
                      type="button"
                      disabled={off}
                      aria-pressed={isSelected}
                      aria-label={formatJalaliIsoDay(iso)}
                      onClick={() => choose(iso)}
                      className={cn(
                        'mx-auto flex size-9 items-center justify-center rounded-lg text-sm transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary/25 disabled:pointer-events-none disabled:opacity-30',
                        isSelected
                          ? 'bg-brand-gradient font-bold text-white shadow-[0_6px_14px_-6px_rgb(99_102_241/0.9)]'
                          : 'text-fg hover:bg-primary-soft hover:text-primary',
                        !isSelected && (leading + index) % 7 === 6 && 'text-danger-fg',
                        !isSelected && iso === todayIso && 'border border-primary/60 font-bold text-primary',
                      )}
                    >
                      {fa(day)}
                    </button>
                  )
                })}
              </div>

              <div className="mt-2 flex items-center justify-between border-t border-line pt-2">
                <button
                  type="button"
                  disabled={isDisabled(todayIso)}
                  onClick={() => choose(todayIso)}
                  className="rounded-lg px-2.5 py-1.5 text-[13px] font-medium text-primary transition hover:bg-primary-soft disabled:pointer-events-none disabled:opacity-40"
                >
                  امروز
                </button>
                {value && (
                  <button
                    type="button"
                    onClick={() => {
                      onChange('')
                      close()
                    }}
                    className="rounded-lg px-2.5 py-1.5 text-[13px] font-medium text-muted transition hover:bg-primary-soft hover:text-primary"
                  >
                    پاک کردن
                  </button>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>,
        document.body,
      )}
    </FieldShell>
  )
}

type JalaliDateFieldProps<T extends FieldValues> = Omit<JalaliDatePickerProps, 'value' | 'onChange' | 'onBlur'> & {
  control: Control<T>
  name: Path<T>
}

/** `JalaliDatePicker` bound to react-hook-form (the form value is the ISO day string). */
export function JalaliDateField<T extends FieldValues>({ control, name, error, ...rest }: JalaliDateFieldProps<T>) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => (
        <JalaliDatePicker
          {...rest}
          error={error ?? fieldState.error?.message}
          value={(field.value as string | undefined) ?? ''}
          onChange={field.onChange}
          onBlur={field.onBlur}
        />
      )}
    />
  )
}
