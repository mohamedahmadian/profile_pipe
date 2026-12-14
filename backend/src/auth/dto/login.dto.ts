import { RequiredText } from '../../common/validation/decorators'

export class LoginDto {
  @RequiredText('نام کاربری')
  username!: string

  @RequiredText('رمز عبور', { trim: false })
  password!: string
}
