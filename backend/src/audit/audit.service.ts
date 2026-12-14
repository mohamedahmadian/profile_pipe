import { Injectable, Logger } from '@nestjs/common'
import { Prisma } from '@prisma/client'
import type { Request } from 'express'
import { parsePageQuery, queryDate, queryString, resolveOrderBy, toPaged, type RawQuery } from '../common/paging'
import type { AuditInfo } from '../common/types'
import { PrismaService } from '../prisma/prisma.service'
import { ACTION_TITLES, MAX_STRING, SENSITIVE_KEY } from './audit.constants'

export interface AuditEntry extends AuditInfo {
  action: string
  userId?: string | null
  username?: string | null
  statusCode: number
  errorMessage?: string | null
}

/** Removes secrets and trims large values before they are stored. */
export function sanitize(value: unknown, depth = 0): unknown {
  if (value === null || value === undefined) return value
  if (typeof value === 'string') return value.length > MAX_STRING ? `${value.slice(0, MAX_STRING)}…` : value
  if (typeof value !== 'object') return value
  if (depth >= 4) return '[…]'
  if (Array.isArray(value)) return value.slice(0, 50).map((v) => sanitize(v, depth + 1))
  const result: Record<string, unknown> = {}
  for (const [key, v] of Object.entries(value as Record<string, unknown>)) {
    result[key] = SENSITIVE_KEY.test(key) ? '***' : sanitize(v, depth + 1)
  }
  return result
}

function clientIp(req: Request) {
  const forwarded = req.headers['x-forwarded-for']
  const first = (Array.isArray(forwarded) ? forwarded[0] : forwarded)?.split(',')[0]?.trim()
  const realIp = req.headers['x-real-ip']
  return first || (Array.isArray(realIp) ? realIp[0] : realIp) || req.ip || null
}

@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name)

  constructor(private readonly prisma: PrismaService) {}

  /** Persists an audit entry. Never throws: logging must not break the request. */
  async write(req: Request, entry: AuditEntry) {
    try {
      await this.prisma.auditLog.create({
        data: {
          userId: entry.userId ?? null,
          username: entry.username ?? null,
          action: entry.action,
          title: ACTION_TITLES[entry.action] ?? entry.action,
          summary: entry.summary?.slice(0, 500) ?? null,
          entity: entry.entity ?? entry.action.split('.')[0],
          entityId: entry.entityId ?? null,
          method: req.method,
          path: req.originalUrl.split('?')[0],
          statusCode: entry.statusCode,
          success: entry.statusCode < 400,
          errorMessage: entry.errorMessage?.slice(0, 500) ?? null,
          ip: clientIp(req),
          userAgent: req.headers['user-agent']?.slice(0, 300) ?? null,
          details: entry.details ? (sanitize(entry.details) as Prisma.InputJsonValue) : undefined,
        },
      })
    } catch (error) {
      this.logger.error('Failed to write audit log', error instanceof Error ? error.stack : String(error))
    }
  }

  /**
   * Paged audit entries. Query: page, pageSize, search, sortBy, sortDir
   * plus filters `success`, `userId`, `action`, `from` and `to` (ISO dates).
   */
  async list(rawQuery: RawQuery) {
    const query = parsePageQuery(rawQuery)

    const where: Prisma.AuditLogWhereInput = {}
    const success = queryString(rawQuery, 'success')
    if (success === 'true' || success === 'false') where.success = success === 'true'
    const userId = queryString(rawQuery, 'userId')
    if (userId) where.userId = userId
    const action = queryString(rawQuery, 'action')
    if (action) where.action = action

    const from = queryDate(rawQuery, 'from')
    const to = queryDate(rawQuery, 'to')
    if (from || to) where.createdAt = { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) }

    if (query.search) {
      const contains = { contains: query.search, mode: 'insensitive' as const }
      where.OR = [
        { username: contains },
        { title: contains },
        { summary: contains },
        { path: contains },
        { ip: contains },
        { errorMessage: contains },
      ]
    }

    const orderBy = resolveOrderBy<Prisma.AuditLogOrderByWithRelationInput>(
      query,
      {
        createdAt: (dir) => ({ createdAt: dir }),
        username: (dir) => ({ username: dir }),
        title: (dir) => ({ title: dir }),
        summary: (dir) => ({ summary: dir }),
        method: (dir) => ({ method: dir }),
        success: (dir) => ({ statusCode: dir }),
        ip: (dir) => ({ ip: dir }),
      },
      { createdAt: 'desc' },
      { id: 'desc' },
    )

    const [total, logs] = await this.prisma.$transaction([
      this.prisma.auditLog.count({ where }),
      this.prisma.auditLog.findMany({ where, orderBy, skip: query.skip, take: query.pageSize }),
    ])
    return toPaged(logs, total, query)
  }
}
