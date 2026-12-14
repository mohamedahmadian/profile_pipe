import { Body, Controller, Get, HttpCode, Post, Put, Query } from '@nestjs/common'
import { ok } from '../common/api-result'
import { AuditContext, CurrentUser, RequirePermissions } from '../common/decorators'
import type { RawQuery } from '../common/paging'
import type { AuditFn, AuthUser } from '../common/types'
import { SmsSendDto, SmsSettingsDto } from './dto/sms.dto'
import { SmsService } from './sms.service'

@Controller('sms')
export class SmsController {
  constructor(private readonly sms: SmsService) {}

  @Get('settings')
  @RequirePermissions('sms.settings.view')
  async getSettings() {
    return ok(await this.sms.getSettingsDto())
  }

  @Put('settings')
  @RequirePermissions('sms.settings.update')
  async updateSettings(@Body() dto: SmsSettingsDto, @AuditContext() audit: AuditFn) {
    return ok(await this.sms.saveSettings(dto, audit), 'تنظیمات پیامک با موفقیت ذخیره شد')
  }

  @Post('send')
  @HttpCode(200)
  @RequirePermissions('sms.send')
  async send(@Body() dto: SmsSendDto, @CurrentUser() user: AuthUser, @AuditContext() audit: AuditFn) {
    const result = await this.sms.sendMany(dto, user, audit)
    return ok(result, result.failed === 0 ? 'پیامک ثبت شد' : 'ارسال برای برخی گیرنده‌ها ناموفق بود')
  }

  @Get('logs')
  @RequirePermissions('sms.logs.list')
  async logs(@Query() query: RawQuery) {
    return ok(await this.sms.listLogs(query))
  }
}
