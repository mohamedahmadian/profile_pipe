import { Injectable } from '@nestjs/common'
import * as bcrypt from 'bcryptjs'
import { AuthUserService } from '../auth/auth-user.service'
import { toMeDto } from '../auth/auth.mapper'
import { ApiException } from '../common/api-exception'
import type { AuditFn, AuthUser } from '../common/types'
import { FilesService } from '../files/files.service'
import { PrismaService } from '../prisma/prisma.service'
import { ChangePasswordDto, UpdateProfileDto } from './dto/profile.dto'

@Injectable()
export class ProfileService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly authUsers: AuthUserService,
    private readonly files: FilesService,
  ) {}

  async update(user: AuthUser, dto: UpdateProfileDto, audit: AuditFn) {
    await this.prisma.user.update({
      where: { id: user.id },
      data: { fullName: dto.fullName, email: dto.email, phone: dto.phone ?? null },
    })
    audit({ summary: 'ویرایش اطلاعات پروفایل خود', entityId: user.id })
    return toMeDto(await this.authUsers.load(user.id))
  }

  async changePassword(user: AuthUser, dto: ChangePasswordDto, audit: AuditFn) {
    audit({ summary: 'تغییر رمز عبور حساب خود', entityId: user.id })

    const record = await this.prisma.user.findUniqueOrThrow({ where: { id: user.id } })
    const valid = await bcrypt.compare(dto.currentPassword, record.passwordHash)
    if (!valid) {
      throw new ApiException(422, 'رمز عبور فعلی اشتباه است', { currentPassword: 'رمز عبور فعلی اشتباه است' })
    }

    if (dto.currentPassword === dto.newPassword) {
      throw new ApiException(422, 'رمز جدید باید با رمز فعلی متفاوت باشد', {
        newPassword: 'رمز جدید باید با رمز فعلی متفاوت باشد',
      })
    }

    await this.prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: await bcrypt.hash(dto.newPassword, 12) },
    })
  }

  async changeAvatar(user: AuthUser, file: Express.Multer.File | undefined, audit: AuditFn) {
    audit({ summary: 'تغییر تصویر پروفایل', entityId: user.id })

    const record = await this.files.saveImage(file, user.id)
    await this.prisma.user.update({ where: { id: user.id }, data: { avatarFileId: record.id } })

    // Clean up the previous avatar.
    if (user.avatarFileId) await this.files.remove(user.avatarFileId)

    return toMeDto(await this.authUsers.load(user.id))
  }
}
