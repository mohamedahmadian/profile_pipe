import { Controller, Get, Query } from '@nestjs/common'
import { ok } from '../common/api-result'
import { RequirePermissions } from '../common/decorators'
import type { RawQuery } from '../common/paging'
import { AuditService } from './audit.service'

@Controller('audit-logs')
export class AuditController {
  constructor(private readonly audit: AuditService) {}

  @Get()
  @RequirePermissions('audit.list')
  async list(@Query() query: RawQuery) {
    return ok(await this.audit.list(query))
  }
}
