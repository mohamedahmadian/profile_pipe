import { IsArray, IsBoolean, IsOptional, IsString } from 'class-validator'
import {
  EmailField,
  OptionalPasswordField,
  PasswordRules,
  PhoneField,
  RequiredText,
  UsernameField,
} from '../../common/validation/decorators'

export class CreateUserDto {
  @UsernameField()
  username!: string

  @EmailField()
  email!: string

  @RequiredText('نام و نام خانوادگی', { max: 100 })
  fullName!: string

  @PhoneField()
  phone?: string | null

  @PasswordRules()
  password!: string

  @IsBoolean({ message: 'وضعیت کاربر معتبر نیست' })
  isActive: boolean = true

  @IsOptional()
  @IsArray({ message: 'نقش‌ها معتبر نیستند' })
  @IsString({ each: true, message: 'نقش‌ها معتبر نیستند' })
  roleIds?: string[]
}

export class UpdateUserDto {
  @UsernameField()
  username!: string

  @EmailField()
  email!: string

  @RequiredText('نام و نام خانوادگی', { max: 100 })
  fullName!: string

  @PhoneField()
  phone?: string | null

  /** Empty / omitted means "keep the current password". */
  @OptionalPasswordField()
  password?: string

  @IsBoolean({ message: 'وضعیت کاربر معتبر نیست' })
  isActive!: boolean
}

export class AssignRolesDto {
  @IsArray({ message: 'نقش‌ها معتبر نیستند' })
  @IsString({ each: true, message: 'نقش‌ها معتبر نیستند' })
  roleIds!: string[]
}
