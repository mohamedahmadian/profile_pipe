import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import { Controller, type Control, type FieldValues, type Path } from 'react-hook-form'
import { AnimatePresence, motion } from 'framer-motion'
import { Check, ChevronDown, Search, SearchX } from 'lucide-react'
import { cn } from '@/lib/utils'
import { controlBase, controlState, FieldShell } from './Field'

export interface SelectOption {
  value: string
  label: string
  /** Secondary text shown next to the label and also searched (e.g. a code). */
  hint?: string
}

/** Lower-cases and unifies Arabic/Persian letters and digits, ignoring spaces and half-spaces, so "بندر عباس" matches "بندرعباس". */
function normalize(text: string) {
  return text
    .toLowerCase()
    .replace(/ي/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\s\u200c]/g, '')
}

/** Maps `{ id, name }` records to options. Wrap in `useMemo` keyed on the data. */
export const toOptions = (items: readonly { id: string; name: string }[] | undefined): SelectOption[] =>
  items?.map((item) => ({ value: item.id, label: item.name })) ?? []

const PANEL_MAX_HEIGHT = 300

interface SearchableSelectProps {
  options: readonly SelectOption[]
  value: string
  onChange: (value: string) => void
  onBlur?: () => void
  label?: string
  error?: string
  hint?: string
  required?: boolean
  disabled?: boolean
  id?: string
  /** Shown when nothing is selected. */
  placeholder?: string
  searchPlaceholder?: string
  /** Adds a first option with the empty value (e.g. "همه استان‌ها" for filters). */
  allLabel?: string
  /** `field` matches form inputs; `compact` matches toolbar filters. */
  size?: 'field' | 'compact'
  className?: string
  wrapperClassName?: string
  ariaLabel?: string
}

/**
 * Select with a search box. Use it for lists that can grow (provinces, countries, roles...); keep the native
 * `<Select>` for 2-6 fixed choices. The panel is portaled and positioned with `fixed`, so it is never clipped by
 * dialogs or scroll containers.
 */
export function SearchableSelect({
  options,
  value,
  onChange,
  onBlur,
  label,
  error,
  hint,
  required,
  disabled,
  id,
  placeholder = 'انتخاب کنید...',
  searchPlaceholder = 'جستجو...',
  allLabel,
  size = 'field',
  className,
  wrapperClassName,
  ariaLabel,
}: SearchableSelectProps) {
  const autoId = useId()
  const fieldId = id ?? autoId
  const listId = `${fieldId}-list`
  const triggerRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLUListElement>(null)
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const [pos, setPos] = useState<{ left: number; width: number; top?: number; bottom?: number } | null>(null)

  const allOptions = useMemo<readonly SelectOption[]>(
    () => (allLabel ? [{ value: '', label: allLabel }, ...options] : options),
    [allLabel, options],
  )
  const selected = allOptions.find((o) => o.value === value)

  const filtered = useMemo(() => {
    const term = normalize(query)
    if (!term) return allOptions
    return allOptions.filter((o) => normalize(`${o.label} ${o.hint ?? ''}`).includes(term))
  }, [allOptions, query])

  const close = useCallback((refocus = true) => {
    setOpen(false)
    setQuery('')
    if (refocus) triggerRef.current?.focus()
  }, [])

  const choose = (option: SelectOption) => {
    onChange(option.value)
    close()
  }

  const place = useCallback(() => {
    const rect = triggerRef.current?.getBoundingClientRect()
    if (!rect) return
    const below = window.innerHeight - rect.bottom
    const above = rect.top
    const openUp = below < 220 && above > below
    setPos(
      openUp
        ? { left: rect.left, width: rect.width, bottom: window.innerHeight - rect.top + 6 }
        : { left: rect.left, width: rect.width, top: rect.bottom + 6 },
    )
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
    const onScroll = (event: Event) => {
      if (panelRef.current?.contains(event.target as Node)) return
      place()
    }
    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('touchstart', onPointerDown)
    window.addEventListener('resize', place)
    window.addEventListener('scroll', onScroll, true)
    const timer = window.setTimeout(() => searchRef.current?.focus(), 30)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('touchstart', onPointerDown)
      window.removeEventListener('resize', place)
      window.removeEventListener('scroll', onScroll, true)
      window.clearTimeout(timer)
    }
  }, [open, close, place, onBlur])

  // Start on the selected option when opening, and on the first match while typing.
  useEffect(() => {
    if (!open) return
    const index = query ? 0 : Math.max(0, filtered.findIndex((o) => o.value === value))
    setActive(index)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, query])

  useEffect(() => {
    if (!open) return
    listRef.current?.querySelector<HTMLElement>(`[data-index="${active}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [open, active])

  const openPanel = () => {
    if (!disabled) setOpen(true)
  }

  const onTriggerKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    // Enter / Space already open it through the button's native click.
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      openPanel()
    }
  }

  const onSearchKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault()
        setActive((i) => (filtered.length ? (i + 1) % filtered.length : 0))
        break
      case 'ArrowUp':
        event.preventDefault()
        setActive((i) => (filtered.length ? (i - 1 + filtered.length) % filtered.length : 0))
        break
      case 'Home':
        event.preventDefault()
        setActive(0)
        break
      case 'End':
        event.preventDefault()
        setActive(Math.max(0, filtered.length - 1))
        break
      case 'Enter':
        event.preventDefault()
        if (filtered[active]) choose(filtered[active])
        break
      case 'Escape':
        // Keep dialogs open: only this panel closes.
        event.preventDefault()
        event.stopPropagation()
        close()
        break
      case 'Tab':
        close()
        break
    }
  }

  const trigger: ReactNode = (
    <button
      ref={triggerRef}
      id={fieldId}
      type="button"
      role="combobox"
      aria-haspopup="listbox"
      aria-expanded={open}
      aria-controls={open ? listId : undefined}
      aria-label={ariaLabel}
      aria-invalid={error ? true : undefined}
      aria-describedby={error ? `${fieldId}-error` : hint ? `${fieldId}-hint` : undefined}
      disabled={disabled}
      onClick={() => (open ? close() : openPanel())}
      onKeyDown={onTriggerKeyDown}
      onBlur={() => {
        if (!open) onBlur?.()
      }}
      className={cn(
        controlBase,
        controlState(error),
        'flex items-center justify-between gap-2 text-start',
        size === 'field' ? 'h-11' : 'h-10',
        className,
      )}
    >
      <span className={cn('truncate', !selected && 'text-muted/70')}>{selected ? selected.label : placeholder}</span>
      <ChevronDown className={cn('size-4 shrink-0 text-muted transition-transform', open && 'rotate-180')} aria-hidden />
    </button>
  )

  return (
    <FieldShell id={fieldId} label={label} error={error} hint={hint} required={required} className={wrapperClassName}>
      {trigger}
      {createPortal(
        <AnimatePresence>
          {open && pos && (
            <motion.div
              ref={panelRef}
              style={{ left: pos.left, width: pos.width, top: pos.top, bottom: pos.bottom }}
              className="fixed z-[90] overflow-hidden rounded-xl border border-line bg-surface shadow-pop"
              initial={{ opacity: 0, y: pos.bottom !== undefined ? 6 : -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.12 }}
            >
              <div className="relative border-b border-line p-2">
                <Search className="pointer-events-none absolute inset-y-0 start-5 my-auto size-4 text-muted" aria-hidden />
                <input
                  ref={searchRef}
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={onSearchKeyDown}
                  placeholder={searchPlaceholder}
                  aria-label={searchPlaceholder}
                  aria-controls={listId}
                  aria-activedescendant={filtered[active] ? `${fieldId}-opt-${active}` : undefined}
                  autoComplete="off"
                  className="h-9 w-full rounded-lg border border-line bg-surface-2 ps-9 pe-3 text-[13px] text-fg placeholder:text-muted/70 focus:border-primary focus:bg-surface focus:outline-none focus:ring-4 focus:ring-primary/15 [&::-webkit-search-cancel-button]:hidden"
                />
              </div>
              <ul
                ref={listRef}
                id={listId}
                role="listbox"
                aria-label={label ?? ariaLabel}
                style={{ maxHeight: PANEL_MAX_HEIGHT - 56 }}
                className="overflow-y-auto p-1"
              >
                {filtered.length === 0 ? (
                  <li className="flex flex-col items-center gap-1.5 px-3 py-6 text-center text-muted">
                    <SearchX className="size-6 opacity-60" aria-hidden />
                    <span className="text-[13px]">موردی پیدا نشد</span>
                  </li>
                ) : (
                  filtered.map((option, index) => {
                    const isSelected = option.value === value
                    return (
                      <li
                        key={option.value || '__all'}
                        id={`${fieldId}-opt-${index}`}
                        data-index={index}
                        role="option"
                        aria-selected={isSelected}
                        onMouseMove={() => setActive(index)}
                        onClick={() => choose(option)}
                        className={cn(
                          'flex cursor-pointer items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm',
                          index === active ? 'bg-primary-soft text-primary' : 'text-fg',
                          isSelected && 'font-bold',
                        )}
                      >
                        <span className="truncate">
                          {option.label}
                          {option.hint && <span className="ms-2 text-xs font-normal text-muted">{option.hint}</span>}
                        </span>
                        {isSelected && <Check className="size-4 shrink-0 text-primary" aria-hidden />}
                      </li>
                    )
                  })
                )}
              </ul>
            </motion.div>
          )}
        </AnimatePresence>,
        document.body,
      )}
    </FieldShell>
  )
}

type ControlledProps<T extends FieldValues> = Omit<SearchableSelectProps, 'value' | 'onChange' | 'onBlur'> & {
  control: Control<T>
  name: Path<T>
}

/** `SearchableSelect` bound to react-hook-form (errors from the schema / server show under the field automatically). */
export function SearchableSelectField<T extends FieldValues>({ control, name, error, ...rest }: ControlledProps<T>) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => (
        <SearchableSelect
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
