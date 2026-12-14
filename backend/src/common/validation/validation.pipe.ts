import { ValidationPipe } from '@nestjs/common'
import type { ValidationError } from 'class-validator'
import { ApiException } from '../api-exception'

/** Flattens class-validator errors into `{ "field.path": "first message" }`. */
export function flattenValidationErrors(
  errors: ValidationError[],
  parent = '',
  result: Record<string, string> = {},
): Record<string, string> {
  for (const error of errors) {
    const key = parent ? `${parent}.${error.property}` : error.property
    const first = error.constraints ? Object.values(error.constraints)[0] : undefined
    if (first && !(key in result)) result[key] = first
    if (error.children?.length) flattenValidationErrors(error.children, key, result)
  }
  return result
}

/** Global pipe: validates/transforms DTOs and reports failures as the API's 422 field-error response. */
export function createValidationPipe() {
  return new ValidationPipe({
    whitelist: true,
    transform: true,
    stopAtFirstError: true,
    exceptionFactory: (errors) => ApiException.validation(flattenValidationErrors(errors)),
  })
}
