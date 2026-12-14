import { Injectable } from '@nestjs/common'
import * as bcrypt from 'bcryptjs'
import type { Request } from 'express'
import { AuditService } from '../audit/audit.service'
import { ApiException } from '../common/api-exception'
import { PrismaService } from '../prisma/prisma.service'
import { normalizePhone } from '../sms/phone'
import { AuthUserService } from './auth-user.service'
import { toMeDto } from './auth.mapper'
import { LoginDto } from './dto/login.dto'
import { TokenService } from './token.service'

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tokens: TokenService,
    private readonly authUsers: AuthUserService,
    private readonly audit: AuditService,
  ) {}

  async login(req: Request, { username, password }: LoginDto) {
    // A customer's username is the mobile number, which may be typed with Persian digits or +98.
    const mobile = normalizePhone(username)
    const user = await this.prisma.user.findFirst({
      where: { OR: [{ username }, { email: username.toLowerCase() }, ...(mobile ? [{ username: mobile }] : [])] },
    })

    // Same message for unknown user / wrong password to avoid user enumeration.
    const valid = user ? await bcrypt.compare(password, user.passwordHash) : false

    if (!user || !valid || !user.isActive) {
      const status = user && valid && !user.isActive ? 403 : 401
      const message = status === 403 ? 'حساب کاربری شما غیرفعال شده است' : 'نام کاربری یا رمز عبور اشتباه است'
      await this.audit.write(req, {
        action: 'auth.login_failed',
        userId: user?.id,
        username: user?.username ?? username.slice(0, 64),
        statusCode: status,
        errorMessage: message,
        entity: 'auth',
        summary: `تلاش ناموفق برای ورود با «${username.slice(0, 64)}»`,
      })
      throw new ApiException(status, message)
    }

    const authUser = await this.authUsers.load(user.id)

    await this.audit.write(req, {
      action: 'auth.login',
      userId: user.id,
      username: user.username,
      statusCode: 200,
      entity: 'auth',
      entityId: user.id,
      summary: `ورود «${user.fullName}» به سیستم`,
    })

    return { ...(await this.tokens.signPair(user.id)), user: toMeDto(authUser) }
  }

  async refresh(refreshToken: unknown) {
    const token = typeof refreshToken === 'string' ? refreshToken : ''
    const userId = token ? await this.tokens.verify(token, 'refresh') : null
    if (!userId) throw new ApiException(401, 'نشست شما منقضی شده است')

    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { id: true, isActive: true } })
    if (!user || !user.isActive) throw new ApiException(401, 'نشست شما منقضی شده است')

    return this.tokens.signPair(user.id)
  }
}
