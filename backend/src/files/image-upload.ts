import { FileInterceptor } from '@nestjs/platform-express'
import { maxUploadBytes } from '../common/upload-limit'

/** Multipart field "file", kept in memory (multer's default) and limited to MAX_UPLOAD_MB. */
export const imageUpload = () => FileInterceptor('file', { limits: { fileSize: maxUploadBytes(), files: 1 } })
