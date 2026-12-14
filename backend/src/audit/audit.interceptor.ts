import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common'
import { HTTP_CODE_METADATA } from '@nestjs/common/constants'
import { Reflector } from '@nestjs/core'
import { from, Observable, throwError } from 'rxjs'
import { catchError, mergeMap } from 'rxjs/operators'
import { AuthUserService } from '../auth/auth-user.service'
import { resolveAuditAction } from '../common/decorators'
import { toErrorPayload } from '../common/errors'
import type { AuthRequest } from '../common/types'
import { AuditService } from './audit.service'

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS'])

/**
 * Writes an audit entry for every mutating request (POST/PUT/PATCH/DELETE) of an authenticated user,
 * whether it succeeded or failed, and drops the cached permissions after a successful write.
 * Denied (403) requests are audited by AccessGuard, since guards run before interceptors.
 */
@Injectable()
export class AuditInterceptor implements NestInterceptor {
  constructor(
    private readonly reflector: Reflector,
    private readonly audit: AuditService,
    private readonly authUsers: AuthUserService,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') return next.handle()

    const req = context.switchToHttp().getRequest<AuthRequest>()
    if (SAFE_METHODS.has(req.method)) return next.handle()

    return next.handle().pipe(
      catchError((error: unknown) => {
        const { status, message } = toErrorPayload(error)
        return from(this.record(context, req, status, message)).pipe(mergeMap(() => throwError(() => error)))
      }),
      mergeMap(async (value: unknown) => {
        const configured = Reflect.getMetadata(HTTP_CODE_METADATA, context.getHandler()) as number | undefined
        await this.record(context, req, configured ?? (req.method === 'POST' ? 201 : 200), null)
        this.authUsers.clearCache()
        return value
      }),
    )
  }

  private async record(context: ExecutionContext, req: AuthRequest, statusCode: number, errorMessage: string | null) {
    const user = req.user
    if (!user) return

    const info = req.auditInfo ?? {}
    const hasJsonBody = req.headers['content-type']?.includes('application/json') && req.body !== undefined

    await this.audit.write(req, {
      action: resolveAuditAction(this.reflector, context, req),
      userId: user.id,
      username: user.username,
      statusCode,
      errorMessage,
      summary: info.summary,
      entity: info.entity,
      entityId: info.entityId ?? (req.params?.id as string | undefined),
      details: { ...(hasJsonBody ? { body: req.body as unknown } : {}), ...(info.details ?? {}) },
    })
  }
}
