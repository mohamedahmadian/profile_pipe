import { applyDecorators } from '@nestjs/common'
import { Transform } from 'class-transformer'
import {
  IsEmail,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  registerDecorator,
  ValidateIf,
  type ValidationArguments,
  type ValidationOptions,
} from 'class-validator'
import { EmptyToNull, ToLatinDigits, ToLowerCase, Trim } from './transforms'

/*
 * Validators are applied in the order they are listed here, and the ValidationPipe is configured with
 * `stopAtFirstError`, so the first failing rule decides the message shown for a field.
 */

/** Required text. Empty / missing values report "<label> الزامی است". */
export function RequiredText(label: string, options: { max?: number; maxMessage?: string; trim?: boolean } = {}) {
  const required = `${label} الزامی است`
  const { max, maxMessage, trim = true } = options
  return applyDecorators(
    IsString({ message: required }),
    IsNotEmpty({ message: required }),
    ...(max ? [MaxLength(max, { message: maxMessage ?? `حداکثر ${max.toLocaleString('fa-IR')} کاراکتر` })] : []),
    ...(trim ? [Trim()] : []),
  )
}

/** Optional text that may be omitted, null or empty; empty values become null. */
export function OptionalText(max: number) {
  return applyDecorators(
    EmptyToNull(),
    IsOptional(),
    IsString({ message: 'مقدار واردشده معتبر نیست' }),
    MaxLength(max, { message: `حداکثر ${max.toLocaleString('fa-IR')} کاراکتر` }),
  )
}

/** Optional positive number (text "" / null / missing = no value). `int` for whole numbers. */
export function OptionalNumber(label: string, options: { max: number; int?: boolean; decimals?: number }) {
  const invalid = `${label} معتبر نیست`
  const min = options.int ? 1 : 10 ** -(options.decimals ?? 3)
  return applyDecorators(
    Transform(({ value }: { value: unknown }) => (value === '' ? null : value)),
    IsOptional(),
    options.int
      ? IsInt({ message: `${label} باید عدد صحیح باشد` })
      : IsNumber({ maxDecimalPlaces: options.decimals ?? 3 }, { message: invalid }),
    Min(min, { message: `${label} باید بیشتر از صفر باشد` }),
    Max(options.max, { message: `${label} نباید بیشتر از ${options.max.toLocaleString('fa-IR')} باشد` }),
  )
}

/** Required Iranian mobile number (Persian digits and +98 / 0098 / 98 prefixes accepted). Store it with `normalizePhone`. */
export function MobileField() {
  const invalid = 'شماره موبایل معتبر نیست (مثل ۰۹۱۲۳۴۵۶۷۸۹)'
  return applyDecorators(
    IsString({ message: 'شماره موبایل الزامی است' }),
    IsNotEmpty({ message: 'شماره موبایل الزامی است' }),
    Matches(/^(?:\+98|0098|98|0)?9\d{9}$/, { message: invalid }),
    ToLatinDigits(),
  )
}

/** Optional text of digits only (national code, postal code...); empty values become null. */
export function OptionalDigits(label: string, options: { min: number; max: number }) {
  const invalid =
    options.min === options.max
      ? `${label} باید ${options.min.toLocaleString('fa-IR')} رقم باشد`
      : `${label} باید ${options.min.toLocaleString('fa-IR')} تا ${options.max.toLocaleString('fa-IR')} رقم باشد`
  return applyDecorators(
    ToLatinDigits(),
    EmptyToNull(),
    IsOptional(),
    IsString({ message: invalid }),
    Matches(new RegExp(`^[0-9]{${options.min},${options.max}}$`), { message: invalid }),
  )
}

export function UsernameField() {
  return applyDecorators(
    IsString({ message: 'نام کاربری الزامی است' }),
    Matches(/^[a-zA-Z0-9_.]{3,32}$/, {
      message: 'نام کاربری باید ۳ تا ۳۲ کاراکتر انگلیسی، عدد، نقطه یا _ باشد',
    }),
    Trim(),
  )
}

export function EmailField() {
  return applyDecorators(
    IsString({ message: 'ایمیل الزامی است' }),
    IsEmail({}, { message: 'ایمیل معتبر نیست' }),
    Trim(),
    ToLowerCase(),
  )
}

/** Optional phone number; empty values become null. */
export function PhoneField() {
  return applyDecorators(
    EmptyToNull(),
    IsOptional(),
    IsString({ message: 'شماره تماس معتبر نیست' }),
    Matches(/^[0-9+\-\s]{7,20}$/, { message: 'شماره تماس معتبر نیست' }),
  )
}

/** Password strength rules (no `required` check, so it can be combined with ValidateIf). */
export function PasswordRules() {
  return applyDecorators(
    IsString({ message: 'رمز عبور الزامی است' }),
    MinLength(6, { message: 'رمز عبور باید حداقل ۶ کاراکتر باشد' }),
  )
}

/** Password that is validated only when a non-empty value is sent. */
export function OptionalPasswordField() {
  return applyDecorators(
    ValidateIf((object: Record<string, unknown>, value: unknown) => value !== undefined && value !== ''),
    PasswordRules(),
  )
}

/** The property must equal another property of the same object (e.g. password confirmation). */
export function Match(property: string, options?: ValidationOptions) {
  return (object: object, propertyName: string) => {
    registerDecorator({
      name: 'match',
      target: object.constructor,
      propertyName,
      constraints: [property],
      options,
      validator: {
        validate(value: unknown, args: ValidationArguments) {
          const [related] = args.constraints as [string]
          return value === (args.object as Record<string, unknown>)[related]
        },
      },
    })
  }
}

/** A string or an array of strings (e.g. SMS recipients). */
export function IsStringOrStringArray(options?: ValidationOptions) {
  return (object: object, propertyName: string) => {
    registerDecorator({
      name: 'isStringOrStringArray',
      target: object.constructor,
      propertyName,
      options,
      validator: {
        validate(value: unknown) {
          return typeof value === 'string' || (Array.isArray(value) && value.every((v) => typeof v === 'string'))
        },
      },
    })
  }
}
