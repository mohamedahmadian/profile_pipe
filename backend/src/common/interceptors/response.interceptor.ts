import { CallHandler, ExecutionContext, Injectable, NestInterceptor, StreamableFile } from '@nestjs/common'
import { Observable } from 'rxjs'
import { map } from 'rxjs/operators'
import { ApiResult } from '../api-result'

/** Wraps every successful response in `{ success: true, data, message? }`. */
@Injectable()
export class ResponseInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') return next.handle()

    return next.handle().pipe(
      map((value: unknown) => {
        if (value instanceof StreamableFile) return value
        if (value instanceof ApiResult) return { success: true, data: value.data, message: value.message }
        return { success: true, data: value }
      }),
    )
  }
}
