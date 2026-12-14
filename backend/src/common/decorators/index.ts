import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common'
import type { Reflector } from '@nestjs/core'
import type { AuditFn, AuditInfo, AuthRequest, AuthUser } from '../types'

export const IS_PUBLIC_KEY = 'isPublic'
export const PERMISSIONS_KEY = 'permissions'
export const AUTHENTICATED_KEY = 'authenticated'
export const AUDIT_ACTION_KEY = 'auditAction'

/** The route needs no authentication. */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true)

/** How a route's permission keys are combined: every key (`all`) or at least one (`any`). */
export interface PermissionRequirement {
  keys: string[]
  mode: 'all' | 'any'
}

/**
 * The route needs ALL of the given permission keys (super-admin roles always pass).
 * Every non-@Public route must declare @RequirePermissions, @RequireAnyPermission or @Authenticated;
 * routes without a declaration are denied (deny by default).
 */
export const RequirePermissions = (...keys: string[]) =>
  SetMetadata(PERMISSIONS_KEY, { keys, mode: 'all' } satisfies PermissionRequirement)

/** The route needs AT LEAST ONE of the given permission keys. */
export const RequireAnyPermission = (...keys: string[]) =>
  SetMetadata(PERMISSIONS_KEY, { keys, mode: 'any' } satisfies PermissionRequirement)

/** The route needs a logged-in user but no specific permission (e.g. own profile, "who am I"). */
export const Authenticated = () => SetMetadata(AUTHENTICATED_KEY, true)

/** Overrides the audit action key (defaults to the first permission key, or "METHOD path"). */
export const AuditAction = (action: string) => SetMetadata(AUDIT_ACTION_KEY, action)

/** The authenticated user resolved by AccessGuard. */
export const CurrentUser = createParamDecorator((_data: unknown, ctx: ExecutionContext): AuthUser => {
  return ctx.switchToHttp().getRequest<AuthRequest>().user as AuthUser
})

/** Adds context (summary, target entity, details) to the audit log entry of this request. */
export const AuditContext = createParamDecorator((_data: unknown, ctx: ExecutionContext): AuditFn => {
  const req = ctx.switchToHttp().getRequest<AuthRequest>()
  return (info: AuditInfo) => {
    req.auditInfo = Object.assign(req.auditInfo ?? {}, info)
  }
})

export function resolveAuditAction(reflector: Reflector, ctx: ExecutionContext, req: AuthRequest) {
  const targets = [ctx.getHandler(), ctx.getClass()]
  return (
    reflector.getAllAndOverride<string | undefined>(AUDIT_ACTION_KEY, targets) ??
    reflector.getAllAndOverride<PermissionRequirement | undefined>(PERMISSIONS_KEY, targets)?.keys[0] ??
    `${req.method} ${req.originalUrl.split('?')[0]}`
  )
}
