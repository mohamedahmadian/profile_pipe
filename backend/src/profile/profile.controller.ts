import { Body, Controller, HttpCode, Post, Put, UploadedFile, UseInterceptors } from '@nestjs/common'
import { ok } from '../common/api-result'
import { AuditAction, AuditContext, Authenticated, CurrentUser } from '../common/decorators'
import type { AuditFn, AuthUser } from '../common/types'
import { imageUpload } from '../files/image-upload'
import { ChangePasswordDto, UpdateProfileDto } from './dto/profile.dto'
import { ProfileService } from './profile.service'

/** Self-service endpoints: any authenticated user may call them (no permission needed). */
@Authenticated()
@Controller('profile')
export class ProfileController {
  constructor(private readonly profile: ProfileService) {}

  @Put()
  @AuditAction('profile.update')
  async update(@CurrentUser() user: AuthUser, @Body() dto: UpdateProfileDto, @AuditContext() audit: AuditFn) {
    return ok(await this.profile.update(user, dto, audit), 'پروفایل با موفقیت ویرایش شد')
  }

  @Post('password')
  @HttpCode(200)
  @AuditAction('profile.password')
  async changePassword(@CurrentUser() user: AuthUser, @Body() dto: ChangePasswordDto, @AuditContext() audit: AuditFn) {
    await this.profile.changePassword(user, dto, audit)
    return ok(null, 'رمز عبور با موفقیت تغییر کرد')
  }

  @Post('avatar')
  @HttpCode(200)
  @AuditAction('profile.avatar')
  @UseInterceptors(imageUpload())
  async changeAvatar(
    @CurrentUser() user: AuthUser,
    @UploadedFile() file: Express.Multer.File | undefined,
    @AuditContext() audit: AuditFn,
  ) {
    return ok(await this.profile.changeAvatar(user, file, audit), 'تصویر پروفایل با موفقیت تغییر کرد')
  }
}
