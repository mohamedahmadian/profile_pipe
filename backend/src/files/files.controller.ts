import {
  Controller,
  Get,
  Param,
  Post,
  Res,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common'
import type { Response } from 'express'
import { ApiException } from '../common/api-exception'
import { ok } from '../common/api-result'
import { AuditContext, CurrentUser, RequirePermissions, Public } from '../common/decorators'
import type { AuditFn, AuthUser } from '../common/types'
import { FilesService, toFileDto } from './files.service'
import { imageUpload } from './image-upload'

@Controller()
export class FilesController {
  constructor(private readonly files: FilesService) {}

  @Post('upload')
  @RequirePermissions('files.upload')
  @UseInterceptors(imageUpload())
  async upload(
    @UploadedFile() file: Express.Multer.File | undefined,
    @CurrentUser() user: AuthUser,
    @AuditContext() audit: AuditFn,
  ) {
    const record = await this.files.saveImage(file, user.id)
    audit({ summary: `بارگذاری فایل «${record.originalName}»`, entityId: record.id })
    return ok(toFileDto(record), 'فایل با موفقیت بارگذاری شد')
  }

  // Public so that logos/avatars can be used in <img> tags. IDs are unguessable (cuid).
  @Public()
  @Get('files/:id')
  async download(@Param('id') id: string, @Res({ passthrough: true }) res: Response) {
    const file = await this.files.read(id)
    if (!file) throw new ApiException(404, 'فایل یافت نشد')

    res.set({
      'Content-Type': file.record.mimeType,
      'Content-Length': String(file.data.length),
      'Cache-Control': 'public, max-age=3600',
      'X-Content-Type-Options': 'nosniff',
      // Neutralises scripts inside SVG files.
      'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox",
      'Cross-Origin-Resource-Policy': 'cross-origin',
    })
    return new StreamableFile(file.data)
  }
}
