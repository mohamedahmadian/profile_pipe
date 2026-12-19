import { IsBoolean, IsOptional, IsString, Matches } from 'class-validator'
import { OptionalText, RequiredText } from '../../common/validation/decorators'
import { EmptyToNull, ToUpperCase, Trim } from '../../common/validation/transforms'

export class CountryDto {
  @RequiredText('نام کشور', { max: 80 })
  name!: string

  @OptionalText(80)
  nameEn?: string | null

  // Validators run bottom-up (see RoleDto): "required" first, then the format.
  @Trim()
  @ToUpperCase()
  @Matches(/^[A-Z]{2,3}$/, { message: 'کد کشور باید ۲ یا ۳ حرف انگلیسی باشد (مثل IR)' })
  @IsString({ message: 'کد کشور الزامی است' })
  code!: string

  @EmptyToNull()
  @IsOptional()
  @Matches(/^\+?[0-9]{1,4}$/, { message: 'پیش‌شماره معتبر نیست (مثل +98)' })
  @IsString({ message: 'پیش‌شماره معتبر نیست (مثل +98)' })
  phoneCode?: string | null

  @IsBoolean({ message: 'وضعیت معتبر نیست' })
  isActive: boolean = true
}

export class ProvinceDto {
  @RequiredText('نام استان', { max: 80 })
  name!: string

  @RequiredText('کشور')
  countryId!: string

  @IsBoolean({ message: 'وضعیت معتبر نیست' })
  isActive: boolean = true
}

export class CityDto {
  @RequiredText('نام شهر', { max: 80 })
  name!: string

  @RequiredText('استان')
  provinceId!: string

  @IsBoolean({ message: 'وضعیت معتبر نیست' })
  isActive: boolean = true
}

export class VehicleTypeDto {
  @RequiredText('نام نوع خودرو', { max: 60 })
  name!: string

  @IsBoolean({ message: 'وضعیت پیش‌فرض معتبر نیست' })
  isDefault: boolean = false

  @IsBoolean({ message: 'وضعیت معتبر نیست' })
  isActive: boolean = true
}
