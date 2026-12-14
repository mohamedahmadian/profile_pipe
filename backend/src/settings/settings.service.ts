import { Injectable } from '@nestjs/common'
import { fileUrl } from '../common/constants'
import type { AuditFn } from '../common/types'
import { FilesService } from '../files/files.service'
import { PrismaService } from '../prisma/prisma.service'
import { UpdateSettingsDto } from './dto/settings.dto'

export const DEFAULT_SETTINGS = {
  projectName: 'پنل مدیریت',
  pageTitle: 'پنل مدیریت | داشبورد',
  logoFileId: '',
}

@Injectable()
export class SettingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly files: FilesService,
  ) {}

  async get() {
    const rows = await this.prisma.setting.findMany()
    const map: Record<string, string> = { ...DEFAULT_SETTINGS }
    for (const row of rows) map[row.key] = row.value
    return {
      projectName: map.projectName,
      pageTitle: map.pageTitle,
      logoFileId: map.logoFileId || null,
      logoUrl: fileUrl(map.logoFileId),
    }
  }

  async update(dto: UpdateSettingsDto, audit: AuditFn) {
    const previous = await this.get()
    audit({ summary: 'ویرایش نام پروژه، عنوان صفحه یا لوگو' })

    const entries: Record<string, string> = {
      projectName: dto.projectName,
      pageTitle: dto.pageTitle,
      logoFileId: dto.logoFileId ?? '',
    }

    await this.prisma.$transaction(
      Object.entries(entries).map(([key, value]) =>
        this.prisma.setting.upsert({ where: { key }, update: { value }, create: { key, value } }),
      ),
    )

    // Remove the replaced logo file so uploads don't pile up.
    if (previous.logoFileId && previous.logoFileId !== (dto.logoFileId ?? null)) {
      await this.files.remove(previous.logoFileId)
    }

    return this.get()
  }
}
