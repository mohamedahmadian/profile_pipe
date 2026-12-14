import { ArgumentsHost, Catch, ExceptionFilter, Logger } from '@nestjs/common'
import type { Response } from 'express'
import { toErrorPayload } from '../errors'

/** Renders every error as `{ success: false, message, errors? }`. */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('Exception')

  catch(exception: unknown, host: ArgumentsHost) {
    if (host.getType() !== 'http') throw exception

    const payload = toErrorPayload(exception)
    if (payload.unexpected) {
      this.logger.error(exception instanceof Error ? (exception.stack ?? exception.message) : String(exception))
    }

    const res = host.switchToHttp().getResponse<Response>()
    if (res.headersSent) return
    res.status(payload.status).json({ success: false, message: payload.message, errors: payload.errors })
  }
}
