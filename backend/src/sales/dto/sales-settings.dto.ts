import { Type } from 'class-transformer'
import { IsNumber, IsObject, IsOptional, Matches, Max, Min, ValidateNested } from 'class-validator'
import { OptionalText } from '../../common/validation/decorators'

export class SellerInfoDto {
  @OptionalText(150)
  name?: string | null

  @OptionalText(20)
  nationalId?: string | null

  @OptionalText(20)
  economicCode?: string | null

  @OptionalText(20)
  postalCode?: string | null

  @OptionalText(40)
  phone?: string | null

  @OptionalText(300)
  address?: string | null
}

export class BankInfoDto {
  @OptionalText(80)
  name?: string | null

  @OptionalText(120)
  owner?: string | null

  @OptionalText(40)
  account?: string | null

  @OptionalText(40)
  sheba?: string | null
}

export class SalesSettingsDto {
  @IsNumber({ maxDecimalPlaces: 2 }, { message: 'درصد مالیات معتبر نیست' })
  @Min(0, { message: 'درصد مالیات نمی‌تواند منفی باشد' })
  @Max(100, { message: 'درصد مالیات نباید بیشتر از ۱۰۰ باشد' })
  vatPercent!: number

  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/, { message: 'ساعت اعتبار قیمت معتبر نیست (مثل 12:00)' })
  priceExpiryTime!: string

  @ValidateNested()
  @Type(() => SellerInfoDto)
  seller!: SellerInfoDto

  @ValidateNested()
  @Type(() => BankInfoDto)
  bank!: BankInfoDto

  @OptionalText(1000)
  proformaNote?: string | null

  @IsOptional()
  @IsObject({ message: 'قالب پیامک‌ها معتبر نیست' })
  smsTemplates?: Record<string, string>
}
