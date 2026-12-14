import { Injectable } from '@nestjs/common'
import type { Prisma, SmsLog } from '@prisma/client'
import { ApiException } from '../common/api-exception'
import { parsePageQuery, queryDate, queryString, resolveOrderBy, toPaged, type RawQuery } from '../common/paging'
import type { AuditFn, AuthUser } from '../common/types'
import { PrismaService } from '../prisma/prisma.service'
import { SmsSendDto, SmsSettingsDto } from './dto/sms.dto'
import { normalizePhone, splitRecipients } from './phone'
import {
  DEFAULT_SMS_SETTINGS,
  MAX_RECIPIENTS,
  SMS_PROVIDERS,
  SMS_SETTING_KEYS as KEYS,
  SMS_STATUS,
} from './sms.constants'
import { createSmsProvider, type SmsProviderResult } from './sms.providers'

export interface SendSmsInput {
  to: string
  message: string
  /** Text stored in the report instead of `message` (e.g. with one-time codes masked). */
  logMessage?: string
  /** Where the message came from, e.g. "manual", "otp", "orders". Shown in the report. */
  source?: string
  user?: { id: string; username: string } | null
}

export function toSmsLogDto(log: SmsLog) {
  return {
    id: log.id,
    userId: log.userId,
    username: log.username,
    recipient: log.recipient,
    message: log.message,
    status: log.status,
    provider: log.provider,
    sender: log.sender,
    source: log.source,
    providerMessageId: log.providerMessageId,
    errorMessage: log.errorMessage,
    createdAt: log.createdAt,
  }
}

@Injectable()
export class SmsService {
  constructor(private readonly prisma: PrismaService) {}

  // ------------------------------------------------------------ settings

  async getSettings() {
    const rows = await this.prisma.setting.findMany({ where: { key: { startsWith: 'sms.' } } })
    const map = new Map(rows.map((r) => [r.key, r.value]))
    const get = (key: string, fallback: string) => map.get(key) ?? fallback
    return {
      enabled: get(KEYS.enabled, String(DEFAULT_SMS_SETTINGS.enabled)) === 'true',
      provider: get(KEYS.provider, DEFAULT_SMS_SETTINGS.provider),
      senderNumber: get(KEYS.senderNumber, ''),
      username: get(KEYS.username, ''),
      apiKey: get(KEYS.apiKey, ''),
    }
  }

  /** Settings as returned to the browser: the API key itself is never sent back. */
  async getSettingsDto() {
    const { apiKey, ...rest } = await this.getSettings()
    return { ...rest, hasApiKey: Boolean(apiKey), providers: SMS_PROVIDERS }
  }

  async saveSettings(dto: SmsSettingsDto, audit: AuditFn) {
    const entries: Record<string, string> = {
      [KEYS.enabled]: String(dto.enabled),
      [KEYS.provider]: dto.provider,
      [KEYS.senderNumber]: dto.senderNumber,
      [KEYS.username]: dto.username,
    }
    // Empty key = keep the stored one.
    if (dto.apiKey) entries[KEYS.apiKey] = dto.apiKey

    await this.prisma.$transaction(
      Object.entries(entries).map(([key, value]) =>
        this.prisma.setting.upsert({ where: { key }, update: { value }, create: { key, value } }),
      ),
    )
    audit({ summary: `ویرایش تنظیمات پیامک (${dto.enabled ? 'فعال' : 'غیرفعال'})` })
    return this.getSettingsDto()
  }

  // ------------------------------------------------------------ sending

  /** True once a real gateway is configured and enabled (the "log" provider never delivers anything). */
  async isOperational() {
    const { enabled, provider } = await this.getSettings()
    return enabled && provider !== 'log'
  }

  /**
   * Sends one SMS and always records it in SmsLog. Never throws: failures are stored with status FAILED.
   * Inject SmsService and call this from anywhere in the backend when an SMS needs to go out.
   */
  async send(input: SendSmsInput): Promise<SmsLog> {
    const settings = await this.getSettings()
    const base = {
      userId: input.user?.id ?? null,
      username: input.user?.username ?? null,
      recipient: input.to,
      message: input.logMessage ?? input.message,
      provider: settings.provider,
      sender: settings.senderNumber || null,
      source: input.source ?? 'system',
    }

    let result: SmsProviderResult
    if (!settings.enabled) {
      result = { status: SMS_STATUS.FAILED, error: 'سامانه پیامک غیرفعال است' }
    } else {
      try {
        result = await createSmsProvider(settings.provider).send(input.to, input.message, {
          sender: settings.senderNumber || null,
          username: settings.username || null,
          apiKey: settings.apiKey || null,
        })
      } catch (error) {
        result = {
          status: SMS_STATUS.FAILED,
          error: error instanceof Error ? error.message : 'خطای ناشناخته در ارسال پیامک',
        }
      }
    }

    return this.prisma.smsLog.create({
      data: {
        ...base,
        status: result.status,
        providerMessageId: result.messageId ?? null,
        errorMessage: result.error ?? null,
      },
    })
  }

  /** Handles the "send SMS" screen: validates and normalizes the recipients, then sends to each one. */
  async sendMany(dto: SmsSendDto, user: AuthUser, audit: AuditFn) {
    const raw = splitRecipients(dto.recipients)
    if (raw.length === 0) throw ApiException.validation({ recipients: 'حداقل یک شماره گیرنده وارد کنید' })
    if (raw.length > MAX_RECIPIENTS) {
      throw ApiException.validation({ recipients: `حداکثر ${MAX_RECIPIENTS} گیرنده در هر ارسال مجاز است` })
    }

    const invalid: string[] = []
    const numbers = new Set<string>()
    for (const item of raw) {
      const normalized = normalizePhone(item)
      if (normalized) numbers.add(normalized)
      else invalid.push(item)
    }
    if (invalid.length > 0) {
      const shown = invalid.slice(0, 5).join('، ')
      throw ApiException.validation({
        recipients: `شماره‌های نامعتبر: ${shown}${invalid.length > 5 ? ' و ...' : ''}`,
      })
    }

    const results: SmsLog[] = []
    for (const to of numbers) {
      results.push(
        await this.send({ to, message: dto.message, source: 'manual', user: { id: user.id, username: user.username } }),
      )
    }

    const failed = results.filter((r) => r.status === SMS_STATUS.FAILED).length
    const summary = { total: results.length, failed, succeeded: results.length - failed }
    audit({
      summary: `ارسال پیامک به ${summary.total.toLocaleString('fa-IR')} گیرنده (${summary.failed.toLocaleString('fa-IR')} ناموفق)`,
    })

    return { ...summary, results: results.map(toSmsLogDto) }
  }

  // ------------------------------------------------------------ report

  /**
   * Paged SMS report. Query: page, pageSize, search, sortBy, sortDir
   * plus filters `status` (LOGGED | SENT | FAILED) and `from` / `to` (ISO dates).
   */
  async listLogs(rawQuery: RawQuery) {
    const query = parsePageQuery(rawQuery)

    const where: Prisma.SmsLogWhereInput = {}
    const status = queryString(rawQuery, 'status')
    if (status && Object.values(SMS_STATUS).includes(status as never)) where.status = status

    const from = queryDate(rawQuery, 'from')
    const to = queryDate(rawQuery, 'to')
    if (from || to) where.createdAt = { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) }

    if (query.search) {
      const contains = { contains: query.search, mode: 'insensitive' as const }
      where.OR = [
        { recipient: contains },
        { message: contains },
        { username: contains },
        { source: contains },
        { errorMessage: contains },
      ]
    }

    const orderBy = resolveOrderBy<Prisma.SmsLogOrderByWithRelationInput>(
      query,
      {
        createdAt: (dir) => ({ createdAt: dir }),
        recipient: (dir) => ({ recipient: dir }),
        message: (dir) => ({ message: dir }),
        status: (dir) => ({ status: dir }),
        username: (dir) => ({ username: dir }),
        source: (dir) => ({ source: dir }),
      },
      { createdAt: 'desc' },
      { id: 'desc' },
    )

    const [total, logs] = await this.prisma.$transaction([
      this.prisma.smsLog.count({ where }),
      this.prisma.smsLog.findMany({ where, orderBy, skip: query.skip, take: query.pageSize }),
    ])
    return toPaged(logs.map(toSmsLogDto), total, query)
  }
}
