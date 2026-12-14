import { Global, Module } from '@nestjs/common'
import { APP_GUARD, DiscoveryModule } from '@nestjs/core'
import { JwtModule } from '@nestjs/jwt'
import { AccessGuard } from './access.guard'
import { AccessPolicyCheck } from './access-policy.check'
import { AuthUserService } from './auth-user.service'
import { AuthController } from './auth.controller'
import { AuthService } from './auth.service'
import { PasswordResetService } from './password-reset.service'
import { RegistrationService } from './registration.service'
import { TokenService } from './token.service'
import { CustomersModule } from '../customers/customers.module'
import { SmsModule } from '../sms/sms.module'

@Global()
@Module({
  imports: [JwtModule.register({}), DiscoveryModule, SmsModule, CustomersModule],
  controllers: [AuthController],
  providers: [
    AuthService,
    PasswordResetService,
    RegistrationService,
    AuthUserService,
    TokenService,
    AccessPolicyCheck,
    { provide: APP_GUARD, useClass: AccessGuard },
  ],
  exports: [AuthUserService, TokenService],
})
export class AuthModule {}
