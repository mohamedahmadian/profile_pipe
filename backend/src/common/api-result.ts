/**
 * Return value of a controller method that wants to attach a message to the standard
 * `{ success: true, data, message }` envelope (see ResponseInterceptor).
 */
export class ApiResult<T> {
  constructor(
    readonly data: T,
    readonly message?: string,
  ) {}
}

export function ok<T>(data: T, message?: string) {
  return new ApiResult(data, message)
}
