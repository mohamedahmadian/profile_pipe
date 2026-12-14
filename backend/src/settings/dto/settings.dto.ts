import { IsOptional, IsString } from 'class-validator'
import { RequiredText } from '../../common/validation/decorators'

export class UpdateSettingsDto {
  @RequiredText('نام پروژه', { max: 60 })
  projectName!: string

  @RequiredText('عنوان صفحه', { max: 100 })
  pageTitle!: string

  @IsOptional()
  @IsString({ message: 'لوگو معتبر نیست' })
  logoFileId?: string | null
}
