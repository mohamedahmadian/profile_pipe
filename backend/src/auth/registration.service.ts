import { createHash, randomInt, timingSafeEqual } from 'node:crypto'
import { Injectable } from '@nestjs/common'
import type { Request } from 'express'
import { AuditService } from '../audit/audit.service'
import { ApiException } from '../common/api-exception'
import { CustomersService } from '../customers/customers.service'
import { PrismaService } from '../prisma/prisma.service'
import { normalizePhone } from '../sms/phone'
import { SmsService } from '../sms/sms.service'
import { AuthUserService } from './auth-user.service'
import { toMeDto } from './auth.mapper'
import type { RegisterCodeRequestDto, RegisterDto } from './dto/register.dto'
import { TokenService } from './token.service'
import { REGISTER_OTP_ENABLED } from './auth.constants'

export const REGISTER_CODE_TTL_MS = 5 * 60_000
export const REGISTER_RESEND_MS = 60_000
const MAX_CODES_PER_HOUR = 5
const MAX_WRONG_ATTEMPTS = 5

const hashCode = (phone: string, code: string) => createHash('sha256').update(`${phone}:${code}`).digest('hex')

/** Customer self-registration from the login page: the mobile number is confirmed with a 6-digit SMS code. */
@Injectable()
export class RegistrationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sms: SmsService,
    private readonly audit: AuditService,
    private readonly customers: CustomersService,
    private readonly tokens: TokenService,
    private readonly authUsers: AuthUserService,
  ) {}

  private mobileOrThrow(raw: string, field: string) {
    const phone = normalizePhone(raw)
    if (!phone || !/^09\d{9}$/.test(phone)) {
      throw ApiException.validation({ [field]: 'شماره موبایل معتبر نیست (مثل ۰۹۱۲۳۴۵۶۷۸۹)' })
    }
    return phone
  }

  async requestCode(req: Request, dto: RegisterCodeRequestDto) {
    if (!REGISTER_OTP_ENABLED) throw new ApiException(404, 'ارسال کد تأیید فعلاً غیرفعال است')
    const phone = this.mobileOrThrow(dto.phone, 'phone')
    if (await this.customers.isMobileTaken(phone)) {
      throw ApiException.validation({ phone: 'کاربری با این شماره موبایل قبلاً ثبت شده است؛ وارد شوید یا رمز عبور را بازیابی کنید' })
    }

    const now = Date.now()
    const recent = await this.prisma.registrationCode.findMany({
      where: { phone, createdAt: { gte: new Date(now - 3_600_000) } },
      orderBy: { createdAt: 'desc' },
      select: { createdAt: true },
    })
    if (recent.length >= MAX_CODES_PER_HOUR) {
      throw new ApiException(429, 'تعداد درخواست کد زیاد بود؛ بعداً دوباره تلاش کنید')
    }
    if (recent[0] && now - recent[0].createdAt.getTime() < REGISTER_RESEND_MS) {
      throw new ApiException(429, 'لطفاً کمی صبر کنید و دوباره کد دریافت کنید')
    }

    const code = String(randomInt(100000, 1000000))
    await this.prisma.$transaction([
      // Only the newest code is valid.
      this.prisma.registrationCode.deleteMany({ where: { phone } }),
      this.prisma.registrationCode.create({
        data: { phone, codeHash: hashCode(phone, code), expiresAt: new Date(now + REGISTER_CODE_TTL_MS) },
      }),
    ])

    const text = (shown: string) =>
      `کد تأیید ثبت‌نام: ${shown}\nاین کد تا ${(REGISTER_CODE_TTL_MS / 60_000).toLocaleString('fa-IR')} دقیقه معتبر است.`
    // Until a real SMS gateway is live nothing reaches the user's phone, so the code is returned to the browser instead.
    const smsOperational = await this.sms.isOperational()
    const log = await this.sms.send({
      to: phone,
      message: text(code),
      // The report is visible to staff: never store the code itself there.
      logMessage: text('******'),
      source: 'registration',
    })
    if (log.status === 'FAILED' && smsOperational) {
      await this.prisma.registrationCode.deleteMany({ where: { phone } })
      throw new ApiException(502, 'ارسال پیامک ناموفق بود؛ بعداً دوباره تلاش کنید')
    }
    await this.audit.write(req, {
      action: 'auth.register_request',
      username: phone,
      statusCode: 200,
      entity: 'auth',
      summary: `درخواست کد ثبت‌نام برای «${phone}»`,
    })
    return {
      resendAfterSeconds: REGISTER_RESEND_MS / 1000,
      expiresInSeconds: REGISTER_CODE_TTL_MS / 1000,
      ...(smsOperational ? {} : { devCode: code }),
    }
  }

  async register(req: Request, dto: RegisterDto) {
    const phone = this.mobileOrThrow(dto.phone, 'phone')
    if (REGISTER_OTP_ENABLED) {
      const invalid = ApiException.validation({ code: 'کد تأیید نادرست یا منقضی شده است' })

      const latest = await this.prisma.registrationCode.findFirst({
        where: { phone, expiresAt: { gt: new Date() } },
        orderBy: { createdAt: 'desc' },
      })
      if (!latest) throw invalid
      if (latest.attempts >= MAX_WRONG_ATTEMPTS) {
        throw ApiException.validation({ code: 'تعداد تلاش‌های ناموفق زیاد بود؛ کد جدید دریافت کنید' })
      }
      const expected = Buffer.from(latest.codeHash)
      const actual = Buffer.from(hashCode(phone, dto.code ?? ''))
      if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
        await this.prisma.registrationCode.update({ where: { id: latest.id }, data: { attempts: { increment: 1 } } })
        throw invalid
      }
    }

    const { customer, userId } = await this.customers.register({
      type: dto.type,
      name: dto.name,
      phone,
      password: dto.password,
    })
    if (REGISTER_OTP_ENABLED) await this.prisma.registrationCode.deleteMany({ where: { phone } })

    const authUser = await this.authUsers.load(userId)
    await this.audit.write(req, {
      action: 'auth.register',
      userId,
      username: phone,
      statusCode: 200,
      entity: 'customer',
      entityId: customer.id,
      summary: `ثبت‌نام مشتری «${customer.name}» از صفحه ورود`,
    })
    return { ...(await this.tokens.signPair(userId)), user: toMeDto(authUser) }
  }
}
