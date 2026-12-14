import { HttpException } from '@nestjs/common'
import { Prisma } from '@prisma/client'
import { ApiException } from './api-exception'
import { maxUploadMb } from './upload-limit'

export interface ErrorPayload {
  status: number
  message: string
  errors?: Record<string, string>
  /** True for errors nobody anticipated (they are logged by the exception filter). */
  unexpected?: boolean
}

const DEFAULT_MESSAGES: Record<number, string> = {
  400: 'درخواست معتبر نیست',
  401: 'ابتدا وارد حساب کاربری شوید',
  403: 'شما به این بخش دسترسی ندارید',
  404: 'مسیر درخواستی یافت نشد',
  405: 'این متد برای این مسیر مجاز نیست',
  409: 'مقدار تکراری است',
  413: 'حجم درخواست بیش از حد مجاز است',
  415: 'نوع محتوای درخواست پشتیبانی نمی‌شود',
  422: 'اطلاعات واردشده معتبر نیست',
  429: 'تعداد درخواست‌ها بیش از حد مجاز است',
}

interface BodyParserError {
  type?: string
  status?: number
  statusCode?: number
}

/** Converts anything thrown while handling a request into the status/message the API returns. */
export function toErrorPayload(error: unknown): ErrorPayload {
  if (error instanceof ApiException) {
    return { status: error.getStatus(), message: error.message, errors: error.errors }
  }

  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === 'P2002') {
      const target = (error.meta?.target as string[] | string | undefined) ?? []
      const errors: Record<string, string> = {}
      for (const field of Array.isArray(target) ? target : [target]) errors[field] = 'این مقدار قبلاً ثبت شده است'
      return { status: 409, message: 'مقدار تکراری است', errors }
    }
    if (error.code === 'P2025') return { status: 404, message: 'مورد درخواستی یافت نشد' }
  }

  // Errors raised by body-parser (malformed / oversized JSON) before reaching a controller.
  const parserError = error as BodyParserError | undefined
  if (parserError?.type === 'entity.parse.failed') return { status: 400, message: 'بدنه درخواست معتبر نیست' }
  if (parserError?.type === 'entity.too.large') return { status: 413, message: DEFAULT_MESSAGES[413] }

  if (error instanceof HttpException) {
    const status = error.getStatus()
    // Nest re-throws malformed JSON bodies as a BadRequestException carrying the SyntaxError message.
    if (status === 400 && /json/i.test(error.message)) return { status, message: 'بدنه درخواست معتبر نیست' }
    // Multer reports oversized uploads with an English message.
    if (status === 413 && /file too large/i.test(error.message)) {
      return { status, message: `حداکثر حجم فایل ${maxUploadMb()} مگابایت است` }
    }
    return { status, message: DEFAULT_MESSAGES[status] ?? error.message }
  }

  if (error instanceof SyntaxError) return { status: 400, message: 'بدنه درخواست معتبر نیست' }

  return { status: 500, message: 'خطای داخلی سرور', unexpected: true }
}
