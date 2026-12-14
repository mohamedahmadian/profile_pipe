import { HttpException } from '@nestjs/common'
import { VALIDATION_MESSAGE } from './constants'

/**
 * Error with an HTTP status, a Persian message and optional field-level errors.
 * It is rendered as `{ success: false, message, errors }`.
 */
export class ApiException extends HttpException {
  constructor(
    status: number,
    message: string,
    public readonly errors?: Record<string, string>,
  ) {
    super({ success: false, message, errors }, status)
  }

  /** 422 with field errors, the shape the frontend uses to highlight form inputs. */
  static validation(errors: Record<string, string>) {
    return new ApiException(422, VALIDATION_MESSAGE, errors)
  }
}
