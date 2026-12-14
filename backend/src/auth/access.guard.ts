import { CanActivate, ExecutionContext, Injectable, Logger } from '@nestjs/common'
import { Reflector } from '@nestjs/core'
import { AuditService } from '../audit/audit.service'
import { ApiException } from '../common/api-exception'
import {
  AUTHENTICATED_KEY,
  IS_PUBLIC_KEY,
  PERMISSIONS_KEY,
  resolveAuditAction,
  type PermissionRequirement,
} from '../common/decorators'
import type { AuthRequest } from '../common/types'
import { AuthUserService } from './auth-user.service'

const FORBIDDEN_MESSAGE = 'شما به این بخش دسترسی ندارید'

/**
 * Global guard with deny-by-default semantics:
 *  - @Public()                      → no authentication
 *  - @RequirePermissions(...)       → authenticated + holds ALL keys
 *  - @RequireAnyPermission(...)     → authenticated + holds AT LEAST ONE key
 *  - @Authenticated()               → authenticated only
 *  - anything else                  → denied (403), even for super-admins
 * Super-admin roles pass every permission check. Denied requests are written to the audit log here,
 * because guards run before interceptors.
 */
@Injectable()
export class AccessGuard implements CanActivate {
  private readonly logger = new Logger(AccessGuard.name)

  constructor(
    private readonly reflector: Reflector,
    private readonly authUsers: AuthUserService,
    private readonly audit: AuditService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (context.getType() !== 'http') return true

    const targets = [context.getHandler(), context.getClass()]
    if (this.reflector.getAllAndOverride<boolean | undefined>(IS_PUBLIC_KEY, targets)) return true

    const req = context.switchToHttp().getRequest<AuthRequest>()
    const user = await this.authUsers.authenticate(req.headers.authorization)
    req.user = user

    const requirement = this.reflector.getAllAndOverride<PermissionRequirement | undefined>(PERMISSIONS_KEY, targets)
    const authenticatedOnly = this.reflector.getAllAndOverride<boolean | undefined>(AUTHENTICATED_KEY, targets)

    if (requirement) {
      if (user.isAdmin || hasRequiredPermissions(user.permissions, requirement)) return true
    } else if (authenticatedOnly) {
      return true
    } else {
      this.logger.error(
        `${req.method} ${req.originalUrl.split('?')[0]} has no access declaration (@RequirePermissions / @Authenticated / @Public); denied`,
      )
    }

    await this.audit.write(req, {
      action: resolveAuditAction(this.reflector, context, req),
      userId: user.id,
      username: user.username,
      statusCode: 403,
      errorMessage: FORBIDDEN_MESSAGE,
      entityId: req.params?.id as string | undefined,
      details: req.headers['content-type']?.includes('application/json') && req.body !== undefined
        ? { body: req.body as unknown }
        : {},
    })
    throw new ApiException(403, FORBIDDEN_MESSAGE)
  }
}

function hasRequiredPermissions(owned: string[], { keys, mode }: PermissionRequirement) {
  if (keys.length === 0) return false
  return mode === 'all' ? keys.every((k) => owned.includes(k)) : keys.some((k) => owned.includes(k))
}
