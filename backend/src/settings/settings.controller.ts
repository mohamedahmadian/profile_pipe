import { Body, Controller, Get, Put } from '@nestjs/common'
import { ok } from '../common/api-result'
import { AuditContext, RequirePermissions, Public } from '../common/decorators'
import type { AuditFn } from '../common/types'
import { UpdateSettingsDto } from './dto/settings.dto'
import { SettingsService } from './settings.service'

@Controller('settings')
export class SettingsController {
  constructor(private readonly settings: SettingsService) {}

  // Used by the login page and layout to show the project name, logo and title.
  @Public()
  @Get('public')
  async getPublic() {
    return ok(await this.settings.get())
  }

  @Put()
  @RequirePermissions('settings.update')
  async update(@Body() dto: UpdateSettingsDto, @AuditContext() audit: AuditFn) {
    return ok(await this.settings.update(dto, audit), 'تنظیمات با موفقیت ذخیره شد')
  }
}
