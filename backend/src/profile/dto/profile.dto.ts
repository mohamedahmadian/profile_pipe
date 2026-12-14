import { EmailField, Match, PasswordRules, PhoneField, RequiredText } from '../../common/validation/decorators'

export class UpdateProfileDto {
  @RequiredText('نام و نام خانوادگی', { max: 100 })
  fullName!: string

  @EmailField()
  email!: string

  @PhoneField()
  phone?: string | null
}

export class ChangePasswordDto {
  @RequiredText('رمز عبور فعلی', { trim: false })
  currentPassword!: string

  @PasswordRules()
  newPassword!: string

  // Validators run bottom-up: "required" first, then the match check.
  @Match('newPassword', { message: 'تکرار رمز عبور با رمز جدید یکسان نیست' })
  @RequiredText('تکرار رمز عبور', { trim: false })
  confirmPassword!: string
}
