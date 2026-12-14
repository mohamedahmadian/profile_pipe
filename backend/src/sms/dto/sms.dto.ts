import { IsBoolean, IsIn, IsOptional, IsString, Matches, MaxLength } from 'class-validator'
import { IsStringOrStringArray, RequiredText } from '../../common/validation/decorators'
import { Trim } from '../../common/validation/transforms'

export class SmsSettingsDto {
  @IsBoolean({ message: 'وضعیت سامانه پیامک معتبر نیست' })
  enabled!: boolean

  @IsIn(['log'], { message: 'سرویس‌دهنده معتبر نیست' })
  provider!: string

  // Validators run bottom-up: type first, then the format.
  @Trim()
  @Matches(/^(\+?[0-9]{3,20})?$/, { message: 'شماره فرستنده معتبر نیست' })
  @IsString({ message: 'شماره فرستنده معتبر نیست' })
  senderNumber!: string

  @Trim()
  @MaxLength(100, { message: 'حداکثر ۱۰۰ کاراکتر' })
  @IsString({ message: 'نام کاربری معتبر نیست' })
  username!: string

  /** Empty / omitted keeps the stored key. */
  @Trim()
  @IsOptional()
  @MaxLength(300, { message: 'حداکثر ۳۰۰ کاراکتر' })
  @IsString({ message: 'کلید API معتبر نیست' })
  apiKey?: string
}

export class SmsSendDto {
  @IsStringOrStringArray({ message: 'شماره گیرنده الزامی است' })
  recipients!: string | string[]

  @RequiredText('متن پیام', { max: 1000, maxMessage: 'متن پیام حداکثر ۱۰۰۰ کاراکتر باشد' })
  message!: string
}
