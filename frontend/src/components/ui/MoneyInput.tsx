import { forwardRef, useCallback, useLayoutEffect, useRef, type ChangeEvent } from 'react'
import { Controller, type Control, type FieldValues, type Path } from 'react-hook-form'
import { toLatinDigits } from '@/lib/format'
import { numberTextToWords } from '@/lib/numberWords'
import { Input, type InputProps } from './Field'

const PERSIAN_DIGITS = '۰۱۲۳۴۵۶۷۸۹'
const toPersianDigits = (text: string) => text.replace(/\d/g, (d) => PERSIAN_DIGITS[Number(d)])

/** Keeps only digits (Persian / Arabic digits are converted). */
export const onlyDigits = (text: string) => toLatinDigits(text).replace(/\D/g, '')

/**
 * Typed text -> plain number text ("1234.5"): digits only, at most one decimal separator (`.`, `٫` or `/`) and only
 * when `decimals > 0`, with the fraction cut to `decimals` digits. Thousand separators are dropped.
 */
export function parseNumberText(text: string, decimals: number) {
  let out = ''
  let hasDot = false
  for (const ch of toLatinDigits(text)) {
    if (ch >= '0' && ch <= '9') out += ch
    else if (decimals > 0 && !hasDot && (ch === '.' || ch === '٫' || ch === '/')) {
      hasDot = true
      out += out ? '.' : '0.'
    }
  }
  if (!hasDot) return out
  const [integer, fraction] = out.split('.')
  return `${integer}.${fraction.slice(0, decimals)}`
}

/** "1234567.5" -> «۱٬۲۳۴٬۵۶۷٫۵» (Persian digits, thousand separators and Persian decimal point). */
export function formatNumberText(raw: string) {
  if (!raw) return ''
  const [integer, fraction] = raw.split('.')
  const grouped = integer.replace(/\B(?=(\d{3})+(?!\d))/g, '٬')
  return toPersianDigits(fraction === undefined ? grouped : `${grouped}٫${fraction}`)
}

export interface NumberInputProps extends Omit<InputProps, 'value' | 'onChange' | 'type' | 'inputMode' | 'dir'> {
  /** Plain number text ("1672728" or "12.5"), never formatted. */
  value: string
  onChange: (value: string) => void
  /** Maximum digits after the decimal point; 0 (default) means whole numbers only. */
  decimals?: number
  /** Unit shown inside the field (e.g. «ریال», «کیلوگرم») and after the number in words. */
  unit?: string
  /** Shows the number in words under the field, e.g. «هزار و چهارصد». Default true. */
  showWords?: boolean
}

/**
 * The app's numeric field: Persian digits, thousand separators while typing, the number written out in words under
 * the box, and the caret stays where the user is typing. The value kept in the form is the plain number text.
 * Use it for amounts, weights and quantities (not for phone numbers, codes or ids).
 */
export const NumberInput = forwardRef<HTMLInputElement, NumberInputProps>(function NumberInput(
  { value, onChange, decimals = 0, unit, showWords = true, hint, className, ...rest },
  ref,
) {
  const inputRef = useRef<HTMLInputElement | null>(null)
  /** How many digits / decimal marks were left of the caret after the last edit, to restore it after formatting. */
  const caretUnits = useRef<number | null>(null)

  const setRefs = useCallback(
    (node: HTMLInputElement | null) => {
      inputRef.current = node
      if (typeof ref === 'function') ref(node)
      else if (ref) ref.current = node
    },
    [ref],
  )

  const display = formatNumberText(value)

  useLayoutEffect(() => {
    const input = inputRef.current
    const units = caretUnits.current
    caretUnits.current = null
    if (!input || units === null || document.activeElement !== input) return
    let position = 0
    let seen = 0
    while (position < display.length && seen < units) {
      if (display[position] !== '٬') seen++
      position++
    }
    input.setSelectionRange(position, position)
  }, [display])

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    const text = event.target.value
    const caret = event.target.selectionStart ?? text.length
    caretUnits.current = [...text.slice(0, caret)].filter((ch) => /[0-9۰-۹٠-٩]/.test(ch) || (decimals > 0 && /[.٫/]/.test(ch))).length
    onChange(parseNumberText(text, decimals))
  }

  const words = showWords ? numberTextToWords(value) : ''

  return (
    <Input
      ref={setRefs}
      type="text"
      inputMode={decimals > 0 ? 'decimal' : 'numeric'}
      autoComplete="off"
      dir="ltr"
      className={['text-start font-medium', className].filter(Boolean).join(' ')}
      endAdornment={unit ? <span className="pe-2 text-xs text-muted">{unit}</span> : undefined}
      hint={[words && `${words}${unit ? ` ${unit}` : ''}`, hint].filter(Boolean).join(' · ') || undefined}
      value={display}
      onChange={handleChange}
      {...rest}
    />
  )
})

/** Amount in rial (`NumberInput` with the unit «ریال»). */
export const MoneyInput = forwardRef<HTMLInputElement, Omit<NumberInputProps, 'unit' | 'decimals'>>(function MoneyInput(props, ref) {
  return <NumberInput ref={ref} unit="ریال" {...props} />
})

type NumberFieldProps<T extends FieldValues> = Omit<NumberInputProps, 'value' | 'onChange'> & { control: Control<T>; name: Path<T> }

/** `NumberInput` bound to react-hook-form. */
export function NumberField<T extends FieldValues>({ control, name, error, ...rest }: NumberFieldProps<T>) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => (
        <NumberInput
          {...rest}
          ref={field.ref}
          onBlur={field.onBlur}
          error={error ?? fieldState.error?.message}
          value={(field.value as string | undefined) ?? ''}
          onChange={field.onChange}
        />
      )}
    />
  )
}

type MoneyFieldProps<T extends FieldValues> = Omit<NumberFieldProps<T>, 'unit' | 'decimals'>

/** `MoneyInput` bound to react-hook-form. */
export function MoneyField<T extends FieldValues>(props: MoneyFieldProps<T>) {
  return <NumberField {...props} unit="ریال" />
}
