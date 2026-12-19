import { IsIn, IsOptional } from 'class-validator'
import { CUSTOMER_TYPES, type CustomerTypeValue } from '../../customers/dto/customer.dto'
import { MobileField, PasswordRules, RequiredText } from '../../common/validation/decorators'
import { ResetCode } from './password-reset.dto'

export class RegisterCodeRequestDto {
  @MobileField()
  phone!: string
}

export class RegisterDto {
  @IsIn(CUSTOMER_TYPES, { message: 'نوع مشتری را انتخاب کنید' })
  type!: CustomerTypeValue

  @RequiredText('نام', { max: 150 })
  name!: string

  @MobileField()
  phone!: string

  @PasswordRules()
  password!: string

  @IsOptional()
  @ResetCode()
  code?: string
}
