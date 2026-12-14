import type { Request } from 'express'

export interface AuthMenu {
  id: string
  key: string
  title: string
  icon: string
  path: string
  section: string
  order: number
}

export interface AuthUser {
  id: string
  username: string
  email: string
  fullName: string
  phone: string | null
  avatarFileId: string | null
  isActive: boolean
  createdAt: Date
  roles: { id: string; name: string; title: string }[]
  isAdmin: boolean
  permissions: string[]
  menus: AuthMenu[]
}

/** Extra context a handler can attach to the audit log entry of its request. */
export interface AuditInfo {
  summary?: string
  entity?: string
  entityId?: string
  details?: Record<string, unknown>
}

export type AuditFn = (info: AuditInfo) => void

export interface AuthRequest extends Request {
  user?: AuthUser
  auditInfo?: AuditInfo
}
