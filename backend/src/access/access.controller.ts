import { Controller, Get } from '@nestjs/common'
import { ok } from '../common/api-result'
import { RequirePermissions } from '../common/decorators'
import { PrismaService } from '../prisma/prisma.service'

/** Read-only catalogue of permissions, used by the role-permission screen. */
@Controller('permissions')
export class AccessController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  @RequirePermissions('permissions.list')
  async list() {
    return ok(await this.prisma.permission.findMany({ orderBy: [{ group: 'asc' }, { key: 'asc' }] }))
  }
}
