import { OmitType } from '@nestjs/mapped-types'
import { IsArray, IsString, Matches } from 'class-validator'
import { OptionalText, RequiredText } from '../../common/validation/decorators'
import { Trim } from '../../common/validation/transforms'

export class CreateRoleDto {
  // Decorators registered last (the topmost) are validated last: "required" must come first.
  @Trim()
  @Matches(/^[a-z][a-z0-9_-]{1,30}$/, { message: 'فقط حروف کوچک انگلیسی، عدد، - و _ (۲ تا ۳۱ کاراکتر)' })
  @IsString({ message: 'نام سیستمی نقش الزامی است' })
  name!: string

  @RequiredText('عنوان نقش', { max: 60 })
  title!: string

  @OptionalText(250)
  description?: string | null
}

/** The system name of a role cannot be changed after creation. */
export class UpdateRoleDto extends OmitType(CreateRoleDto, ['name'] as const) {}

export class PermissionIdsDto {
  @IsArray({ message: 'دسترسی‌ها معتبر نیستند' })
  @IsString({ each: true, message: 'دسترسی‌ها معتبر نیستند' })
  permissionIds!: string[]
}
