import { Injectable } from '@nestjs/common'
import { ApiException } from '../common/api-exception'
import { fileUrl } from '../common/constants'
import { maxUploadBytes, maxUploadMb } from '../common/upload-limit'
import { PrismaService } from '../prisma/prisma.service'
import { StorageService } from '../storage/storage.service'

const ALLOWED_TYPES: Record<string, string[]> = {
  'image/png': ['.png'],
  'image/jpeg': ['.jpg', '.jpeg'],
  'image/webp': ['.webp'],
  'image/gif': ['.gif'],
  'image/svg+xml': ['.svg'],
}

/** Multer decodes multipart file names as latin1; browsers send UTF-8. */
function decodeFileName(name: string) {
  return Buffer.from(name, 'latin1').toString('utf8')
}

export function toFileDto(file: { id: string; originalName: string; mimeType: string; size: number; createdAt: Date }) {
  return {
    id: file.id,
    originalName: file.originalName,
    mimeType: file.mimeType,
    size: file.size,
    url: fileUrl(file.id),
    createdAt: file.createdAt,
  }
}

@Injectable()
export class FilesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
  ) {}

  /** Validates an uploaded image and persists it through the configured storage provider. */
  async saveImage(file: Express.Multer.File | undefined, uploadedById: string | null) {
    if (!file) throw new ApiException(400, 'فایلی ارسال نشده است')

    const extensions = ALLOWED_TYPES[file.mimetype]
    if (!extensions) throw new ApiException(400, 'فقط فایل‌های تصویری (PNG, JPG, WEBP, GIF, SVG) مجاز هستند')

    const originalName = decodeFileName(file.originalname)
    const lowerName = originalName.toLowerCase()
    if (!extensions.some((ext) => lowerName.endsWith(ext))) {
      throw new ApiException(400, 'پسوند فایل با نوع آن همخوانی ندارد')
    }
    if (file.size === 0) throw new ApiException(400, 'فایل خالی است')
    if (file.size > maxUploadBytes()) throw new ApiException(413, `حداکثر حجم فایل ${maxUploadMb()} مگابایت است`)

    const { storedName } = await this.storage.save(file.buffer, { originalName })

    return this.prisma.fileRecord.create({
      data: {
        originalName: originalName.slice(0, 200),
        storedName,
        mimeType: file.mimetype,
        size: file.size,
        driver: this.storage.driver,
        uploadedById,
      },
    })
  }

  /** Reads a stored file; returns null when the record or the physical file is missing. */
  async read(id: string) {
    const record = await this.prisma.fileRecord.findUnique({ where: { id } })
    if (!record) return null
    try {
      return { record, data: await this.storage.read(record.storedName) }
    } catch (error) {
      if ((error as NodeJS.ErrnoException)?.code === 'ENOENT') return null
      throw error
    }
  }

  /** Removes a file from storage and the database (no-op when it does not exist). */
  async remove(id: string) {
    const record = await this.prisma.fileRecord.findUnique({ where: { id } })
    if (!record) return
    await this.storage.delete(record.storedName)
    await this.prisma.fileRecord.delete({ where: { id: record.id } })
  }
}
