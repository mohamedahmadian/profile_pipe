import { z } from 'zod'
import { cardDigits, isValidCardNumber } from './card'
import { toLatinDigits as normalizeDigits, toNumberText } from './format'

/**
 * Shared zod rules for every form. The same rules exist on the backend
 * (`backend/src/common/validation/decorators.ts`); change both together.
 */

const fa = (n: number) => n.toLocaleString('fa-IR')

export const PASSWORD_MIN_LENGTH = 6
export const PASSWORD_HINT = `حداقل ${fa(PASSWORD_MIN_LENGTH)} کاراکتر`

/** Password: only a minimum length (digits-only is fine). */
export const passwordRule = z.string().min(PASSWORD_MIN_LENGTH, `رمز عبور باید حداقل ${fa(PASSWORD_MIN_LENGTH)} کاراکتر باشد`)

/** Optional password (empty = none); mirrors `OptionalPasswordField` on the backend. */
export const optionalPasswordRule = z
  .string()
  .refine((v) => v === '' || v.length >= PASSWORD_MIN_LENGTH, `رمز عبور باید حداقل ${fa(PASSWORD_MIN_LENGTH)} کاراکتر باشد`)

/** Required, trimmed text: "<label> الزامی است" / "حداکثر N کاراکتر". */
export const requiredText = (label: string, max = 100) =>
  z.string().trim().min(1, `${label} الزامی است`).max(max, `حداکثر ${fa(max)} کاراکتر`)

/** Optional, trimmed text (empty string allowed). */
export const optionalText = (max = 100) => z.string().trim().max(max, `حداکثر ${fa(max)} کاراکتر`)

/** Required `<select>` value (empty string = nothing chosen). */
export const requiredSelect = (message: string) => z.string().min(1, message)

export const usernameRule = z
  .string()
  .trim()
  .regex(/^[a-zA-Z0-9_.]{3,32}$/, 'نام کاربری باید ۳ تا ۳۲ کاراکتر انگلیسی، عدد، نقطه یا _ باشد')

export const emailRule = z.string().trim().min(1, 'ایمیل الزامی است').email('ایمیل معتبر نیست')

/** Optional phone number (empty string allowed). */
export const phoneRule = z
  .string()
  .trim()
  .refine((v) => v === '' || /^[0-9+\-\s]{7,20}$/.test(v), 'شماره تماس معتبر نیست')

/*
 * Sales screens: mirrors `OptionalNumber`, `MobileField` and `OptionalDigits` in backend/src/common/validation/decorators.ts.
 * Numbers are typed as text; use `toOptionalNumber` to turn the value into the payload.
 */

/** Text field holding an optional positive number (empty allowed). */
export const optionalNumber = (label: string, options: { max: number; int?: boolean; decimals?: number }) =>
  z
    .string()
    .trim()
    .refine((v) => {
      if (v === '') return true
      const n = Number(toNumberText(v))
      if (!Number.isFinite(n) || n <= 0) return false
      if (options.int) return Number.isInteger(n)
      const decimals = options.decimals ?? 3
      return Math.abs(n * 10 ** decimals - Math.round(n * 10 ** decimals)) < 1e-6
    }, `${label} معتبر نیست`)
    .refine((v) => v === '' || Number(toNumberText(v)) <= options.max, `${label} نباید بیشتر از ${fa(options.max)} باشد`)

/** "" -> null, otherwise the number (Persian digits and «٫» accepted). */
export const toOptionalNumber = (value: string): number | null => (value.trim() === '' ? null : Number(toNumberText(value)))

/** Required Iranian mobile number. */
export const mobileRule = z
  .string()
  .trim()
  .min(1, 'شماره موبایل الزامی است')
  .transform(normalizeDigits)
  .refine((v) => /^(?:\+98|0098|98|0)?9\d{9}$/.test(v), 'شماره موبایل معتبر نیست (مثل ۰۹۱۲۳۴۵۶۷۸۹)')

/** Optional text made of digits only (national code, postal code...). */
export const optionalDigits = (label: string, min: number, max: number) =>
  z
    .string()
    .trim()
    .transform(normalizeDigits)
    .refine(
      (v) => v === '' || new RegExp(`^[0-9]{${min},${max}}$`).test(v),
      min === max ? `${label} باید ${fa(min)} رقم باشد` : `${label} باید ${fa(min)} تا ${fa(max)} رقم باشد`,
    )

/** Required price in rial (text with optional thousand separators). */
export const priceRule = z
  .string()
  .trim()
  .min(1, 'قیمت الزامی است')
  .refine((v) => /^[0-9]+$/.test(toNumberText(v)), 'قیمت باید عدد صحیح باشد')
  .refine((v) => Number(toNumberText(v)) > 0, 'قیمت باید بیشتر از صفر باشد')
  .refine((v) => Number(toNumberText(v)) <= 2_000_000_000, 'قیمت واردشده بیش از حد مجاز است')

/** Required amount in rial (whole number). */
export const amountRule = (label = 'مبلغ', min = 1000, max = 1_000_000_000_000) =>
  z
    .string()
    .trim()
    .min(1, `${label} الزامی است`)
    .refine((v) => /^[0-9]+$/.test(toNumberText(v)), `${label} باید عدد صحیح باشد`)
    .refine((v) => Number(toNumberText(v)) >= min, `${label} باید حداقل ${fa(min)} ریال باشد`)
    .refine((v) => Number(toNumberText(v)) <= max, `${label} بیش از حد مجاز است`)

/*
 * Bank card fields of the (test) payment gateway page; mirror `CardInputDto` / `PayDto` in backend/src/gateway/dto/gateway.dto.ts.
 */
export const cardNumberRule = z
  .string()
  .trim()
  .refine((v) => cardDigits(v).length === 16, 'شماره کارت باید ۱۶ رقم باشد')
  .refine((v) => cardDigits(v).length !== 16 || isValidCardNumber(cardDigits(v)), 'شماره کارت نامعتبر است')

export const cvv2Rule = z
  .string()
  .trim()
  .transform(normalizeDigits)
  .refine((v) => /^[0-9]{3,4}$/.test(v), 'CVV2 باید ۳ یا ۴ رقم باشد')

export const cardMonthRule = z
  .string()
  .trim()
  .transform(normalizeDigits)
  .refine((v) => /^[0-9]{1,2}$/.test(v) && Number(v) >= 1 && Number(v) <= 12, 'ماه نامعتبر است')

export const cardYearRule = z
  .string()
  .trim()
  .transform(normalizeDigits)
  .refine((v) => /^[0-9]{2}$/.test(v), 'سال را دو رقمی وارد کنید')

/** Dynamic password («رمز پویا»): 5 to 8 digits. */
export const dynamicPasswordRule = z
  .string()
  .trim()
  .transform(normalizeDigits)
  .refine((v) => /^[0-9]{5,8}$/.test(v), 'رمز پویا باید ۵ تا ۸ رقم باشد')

/** Required weight in kg (up to 3 decimals). `allowZero` for final line weights. */
export const weightRule = (label = 'وزن', options: { max?: number; allowZero?: boolean } = {}) => {
  const max = options.max ?? 1_000_000
  return z
    .string()
    .trim()
    .min(1, `${label} الزامی است`)
    .refine((v) => {
      const n = Number(toNumberText(v))
      return Number.isFinite(n) && Math.abs(n * 1000 - Math.round(n * 1000)) < 1e-6
    }, `${label} معتبر نیست`)
    .refine((v) => (options.allowZero ? Number(toNumberText(v)) >= 0 : Number(toNumberText(v)) > 0), `${label} باید بیشتر از صفر باشد`)
    .refine((v) => Number(toNumberText(v)) <= max, `${label} نباید بیشتر از ${fa(max)} باشد`)
}

/** Driver licence plate / vehicle fields share these rules with the backend `DriverInputDto`. */
export const plateRule = requiredText('شماره پلاک', 30)
