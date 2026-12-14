import { applyDecorators } from '@nestjs/common'
import { IsString, Matches } from 'class-validator'
import { PasswordRules, RequiredText } from '../../common/validation/decorators'
import { ToLatinDigits } from '../../common/validation/transforms'

export class ForgotPasswordDto {
  /** Username, e-mail or mobile number (the username of a customer is the mobile number). */
  @RequiredText('نام کاربری یا شماره موبایل')
  username!: string
}

export function ResetCode() {
  const invalid = 'کد تأیید باید ۶ رقم باشد'
  return applyDecorators(ToLatinDigits(), IsString({ message: invalid }), Matches(/^[0-9]{6}$/, { message: invalid }))
}

export class ResetPasswordDto {
  @RequiredText('نام کاربری یا شماره موبایل')
  username!: string

  @ResetCode()
  code!: string

  @PasswordRules()
  password!: string
}
