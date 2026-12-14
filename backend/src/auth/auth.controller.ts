import { Body, Controller, Get, HttpCode, Post, Req } from '@nestjs/common'
import type { Request } from 'express'
import { ok } from '../common/api-result'
import { AuditAction, Authenticated, CurrentUser, Public } from '../common/decorators'
import type { AuthUser } from '../common/types'
import { toMeDto } from './auth.mapper'
import { AuthService } from './auth.service'
import { LoginDto } from './dto/login.dto'
import { ForgotPasswordDto, ResetPasswordDto } from './dto/password-reset.dto'
import { RegisterCodeRequestDto, RegisterDto } from './dto/register.dto'
import { PasswordResetService } from './password-reset.service'
import { RegistrationService } from './registration.service'

@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly passwordReset: PasswordResetService,
    private readonly registration: RegistrationService,
  ) {}

  @Public()
  @Post('login')
  @HttpCode(200)
  async login(@Req() req: Request, @Body() dto: LoginDto) {
    return ok(await this.auth.login(req, dto), 'با موفقیت وارد شدید')
  }

  /** Sends a one-time code to the account's mobile number. Same answer for unknown accounts. */
  @Public()
  @Post('forgot-password')
  @HttpCode(200)
  async forgotPassword(@Req() req: Request, @Body() dto: ForgotPasswordDto) {
    return ok(await this.passwordReset.request(req, dto), 'اگر حساب کاربری با این مشخصات وجود داشته باشد، کد تأیید پیامک می‌شود')
  }

  @Public()
  @Post('reset-password')
  @HttpCode(200)
  async resetPassword(@Req() req: Request, @Body() dto: ResetPasswordDto) {
    await this.passwordReset.reset(req, dto)
    return ok(null, 'رمز عبور جدید ثبت شد؛ اکنون وارد شوید')
  }

  /** Customer self-registration, step 1: sends a confirmation code to the mobile number. */
  @Public()
  @Post('register/request-code')
  @HttpCode(200)
  async registerRequestCode(@Req() req: Request, @Body() dto: RegisterCodeRequestDto) {
    return ok(await this.registration.requestCode(req, dto), 'کد تأیید پیامک شد')
  }

  /** Customer self-registration, step 2: verifies the code, creates the customer + login and signs in. */
  @Public()
  @Post('register')
  @HttpCode(200)
  async register(@Req() req: Request, @Body() dto: RegisterDto) {
    return ok(await this.registration.register(req, dto), 'ثبت‌نام با موفقیت انجام شد')
  }

  @Public()
  @Post('refresh')
  @HttpCode(200)
  async refresh(@Body() body: { refreshToken?: unknown }) {
    return ok(await this.auth.refresh(body?.refreshToken))
  }

  /** Tokens are stateless; the client discards them. The call exists so logouts are audited. */
  @Authenticated()
  @Post('logout')
  @HttpCode(200)
  @AuditAction('auth.logout')
  logout() {
    return ok(null, 'با موفقیت خارج شدید')
  }

  @Authenticated()
  @Get('me')
  me(@CurrentUser() user: AuthUser) {
    return ok(toMeDto(user))
  }
}
