import { Module } from '@nestjs/common'
import { ConfigModule } from '@nestjs/config'
import { APP_FILTER, APP_INTERCEPTOR, APP_PIPE } from '@nestjs/core'
import { AccessModule } from './access/access.module'
import { AuditModule } from './audit/audit.module'
import { AuthModule } from './auth/auth.module'
import { BaseInfoModule } from './base-info/base-info.module'
import { CatalogModule } from './catalog/catalog.module'
import { CustomersModule } from './customers/customers.module'
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter'
import { ResponseInterceptor } from './common/interceptors/response.interceptor'
import { createValidationPipe } from './common/validation/validation.pipe'
import { validateEnv } from './config/env.validation'
import { DashboardModule } from './dashboard/dashboard.module'
import { FilesModule } from './files/files.module'
import { GatewayModule } from './gateway/gateway.module'
import { PrismaModule } from './prisma/prisma.module'
import { ProfileModule } from './profile/profile.module'
import { RolesModule } from './roles/roles.module'
import { SalesModule } from './sales/sales.module'
import { SettingsModule } from './settings/settings.module'
import { SmsModule } from './sms/sms.module'
import { UsersModule } from './users/users.module'

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),
    PrismaModule,
    AuditModule,
    AuthModule,
    UsersModule,
    RolesModule,
    AccessModule,
    BaseInfoModule,
    CatalogModule,
    CustomersModule,
    GatewayModule,
    SalesModule,
    SmsModule,
    SettingsModule,
    FilesModule,
    ProfileModule,
    DashboardModule,
  ],
  providers: [
    { provide: APP_PIPE, useFactory: createValidationPipe },
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
    { provide: APP_INTERCEPTOR, useClass: ResponseInterceptor },
  ],
})
export class AppModule {}
