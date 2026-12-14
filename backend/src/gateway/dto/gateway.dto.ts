import { Transform } from 'class-transformer'
import { IsInt, IsString, Matches, Max, Min } from 'class-validator'

const toLatin = (text: string) =>
  text.replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0)).replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))

/** Latin digits only, without spaces or dashes ("۶۰۳۷ ۹۹۱۲" -> "60379912"). */
const Digits = () => Transform(({ value }) => (typeof value === 'string' ? toLatin(value).replace(/[\s-]/g, '') : value))

const ToInt = () => Transform(({ value }) => (typeof value === 'string' && /^\d+$/.test(toLatin(value.trim())) ? Number(toLatin(value.trim())) : value))

/** Card data typed on the gateway page. Only the masked number is stored; CVV2, expiry and password are discarded. */
export class CardInputDto {
  @Digits()
  @Matches(/^\d{16}$/, { message: 'شماره کارت باید ۱۶ رقم باشد' })
  pan!: string

  @Digits()
  @Matches(/^\d{3,4}$/, { message: 'CVV2 باید ۳ یا ۴ رقم باشد' })
  cvv2!: string

  @ToInt()
  @IsInt({ message: 'ماه انقضا معتبر نیست' })
  @Min(1, { message: 'ماه انقضا معتبر نیست' })
  @Max(12, { message: 'ماه انقضا معتبر نیست' })
  expMonth!: number

  /** Two-digit Jalali year, e.g. 05 for 1405. */
  @ToInt()
  @IsInt({ message: 'سال انقضا معتبر نیست' })
  @Min(0, { message: 'سال انقضا معتبر نیست' })
  @Max(99, { message: 'سال انقضا معتبر نیست' })
  expYear!: number
}

export class PayDto extends CardInputDto {
  /** Dynamic password («رمز پویا»), 5 to 8 digits. */
  @Digits()
  @IsString({ message: 'رمز پویا را وارد کنید' })
  @Matches(/^\d{5,8}$/, { message: 'رمز پویا باید ۵ تا ۸ رقم باشد' })
  pin!: string
}
