import { createHash, randomInt, timingSafeEqual } from 'node:crypto'
import { Injectable } from '@nestjs/common'
import * as bcrypt from 'bcryptjs'
import type { Request } from 'express'
import { AuditService } from '../audit/audit.service'
import { ApiException } from '../common/api-exception'
import { PrismaService } from '../prisma/prisma.service'
import { normalizePhone } from '../sms/phone'
import { SmsService } from '../sms/sms.service'
import type { ForgotPasswordDto, ResetPasswordDto } from './dto/password-reset.dto'

export const RESET_CODE_TTL_MS = 5 * 60_000
export const RESET_RESEND_MS = 60_000
const MAX_CODES_PER_HOUR = 5
const MAX_WRONG_ATTEMPTS = 5

const hashCode = (userId: string, code: string) => createHash('sha256').update(`${userId}:${code}`).digest('hex')

/** "Forgot password": a 6-digit code is sent by SMS to the account's mobile number and exchanged for a new password. */
@Injectable()
export class PasswordResetService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sms: SmsService,
    private readonly audit: AuditService,
  ) {}

  /**
   * Always answers the same way (known or unknown account, cooldown, no mobile...) so the endpoint
   * cannot be used to find out which usernames exist.
   */
  async request(req: Request, { username }: ForgotPasswordDto) {
    // Until a real SMS gateway is live nothing reaches the phone, so the code is returned to the browser instead.
    // Unsendable cases (unknown account, cooldown...) get a random decoy code so the answer never reveals which usernames exist.
    const smsOperational = await this.sms.isOperational()
    const response: { resendAfterSeconds: number; expiresInSeconds: number; devCode?: string } = {
      resendAfterSeconds: RESET_RESEND_MS / 1000,
      expiresInSeconds: RESET_CODE_TTL_MS / 1000,
      ...(smsOperational ? {} : { devCode: String(randomInt(100000, 1000000)) }),
    }
    const user = await this.findUser(username)
    const phone = user?.phone ? normalizePhone(user.phone) : null
    if (!user || !user.isActive || !phone) return response

    const now = Date.now()
    const recent = await this.prisma.passwordResetCode.findMany({
      where: { userId: user.id, createdAt: { gte: new Date(now - 3_600_000) } },
      orderBy: { createdAt: 'desc' },
      select: { createdAt: true },
    })
    if (recent.length >= MAX_CODES_PER_HOUR) return response
    if (recent[0] && now - recent[0].createdAt.getTime() < RESET_RESEND_MS) return response

    const code = String(randomInt(100000, 1000000))
    if (!smsOperational) response.devCode = code
    await this.prisma.$transaction([
      // Only the newest code is valid.
      this.prisma.passwordResetCode.deleteMany({ where: { userId: user.id, usedAt: null } }),
      this.prisma.passwordResetCode.create({
        data: { userId: user.id, codeHash: hashCode(user.id, code), expiresAt: new Date(now + RESET_CODE_TTL_MS) },
      }),
    ])

    const text = (shown: string) =>
      `کد بازیابی رمز عبور: ${shown}\nاین کد تا ${(RESET_CODE_TTL_MS / 60_000).toLocaleString('fa-IR')} دقیقه معتبر است.`
    await this.sms.send({
      to: phone,
      message: text(code),
      // The report is visible to staff: never store the code itself there.
      logMessage: text('******'),
      source: 'password-reset',
      user: { id: user.id, username: user.username },
    })
    await this.audit.write(req, {
      action: 'auth.password_reset_request',
      userId: user.id,
      username: user.username,
      statusCode: 200,
      entity: 'auth',
      entityId: user.id,
      summary: `درخواست کد بازیابی رمز عبور برای «${user.username}»`,
    })
    return response
  }

  async reset(req: Request, { username, code, password }: ResetPasswordDto) {
    const invalid = ApiException.validation({ code: 'کد تأیید نادرست یا منقضی شده است' })
    const user = await this.findUser(username)
    if (!user || !user.isActive) throw invalid

    const latest = await this.prisma.passwordResetCode.findFirst({
      where: { userId: user.id, usedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: 'desc' },
    })
    if (!latest) throw invalid
    if (latest.attempts >= MAX_WRONG_ATTEMPTS) {
      throw ApiException.validation({ code: 'تعداد تلاش‌های ناموفق زیاد بود؛ کد جدید دریافت کنید' })
    }

    const expected = Buffer.from(latest.codeHash)
    const actual = Buffer.from(hashCode(user.id, code))
    if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
      await this.prisma.passwordResetCode.update({ where: { id: latest.id }, data: { attempts: { increment: 1 } } })
      throw invalid
    }

    const passwordHash = await bcrypt.hash(password, 12)
    await this.prisma.$transaction([
      this.prisma.user.update({ where: { id: user.id }, data: { passwordHash } }),
      this.prisma.passwordResetCode.deleteMany({ where: { userId: user.id } }),
    ])
    await this.audit.write(req, {
      action: 'auth.password_reset',
      userId: user.id,
      username: user.username,
      statusCode: 200,
      entity: 'auth',
      entityId: user.id,
      summary: `تعیین رمز عبور جدید برای «${user.username}» با کد پیامکی`,
    })
  }

  /** Username, e-mail, or a mobile number written in any format (the username of a customer is the mobile). */
  private findUser(identifier: string) {
    const value = identifier.trim()
    const mobile = normalizePhone(value)
    return this.prisma.user.findFirst({
      where: { OR: [{ username: value }, { email: value.toLowerCase() }, ...(mobile ? [{ username: mobile }] : [])] },
    })
  }
}
