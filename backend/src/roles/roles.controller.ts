import { Body, Controller, Delete, Get, Param, Post, Put, Query } from '@nestjs/common'
import { ok } from '../common/api-result'
import { AuditContext, RequirePermissions } from '../common/decorators'
import type { RawQuery } from '../common/paging'
import type { AuditFn } from '../common/types'
import { CreateRoleDto, PermissionIdsDto, UpdateRoleDto } from './dto/role.dto'
import { RolesService } from './roles.service'

@Controller('roles')
export class RolesController {
  constructor(private readonly roles: RolesService) {}

  @Get()
  @RequirePermissions('roles.list')
  async list(@Query() query: RawQuery) {
    return ok(await this.roles.list(query))
  }

  @Get(':id')
  @RequirePermissions('roles.list')
  async get(@Param('id') id: string) {
    return ok(await this.roles.get(id))
  }

  @Post()
  @RequirePermissions('roles.create')
  async create(@Body() dto: CreateRoleDto, @AuditContext() audit: AuditFn) {
    return ok(await this.roles.create(dto, audit), 'نقش با موفقیت ایجاد شد')
  }

  @Put(':id')
  @RequirePermissions('roles.update')
  async update(@Param('id') id: string, @Body() dto: UpdateRoleDto, @AuditContext() audit: AuditFn) {
    return ok(await this.roles.update(id, dto, audit), 'نقش با موفقیت ویرایش شد')
  }

  @Delete(':id')
  @RequirePermissions('roles.delete')
  async remove(@Param('id') id: string, @AuditContext() audit: AuditFn) {
    await this.roles.remove(id, audit)
    return ok(null, 'نقش با موفقیت حذف شد')
  }

  @Put(':id/permissions')
  @RequirePermissions('roles.assignPermissions')
  async assignPermissions(@Param('id') id: string, @Body() dto: PermissionIdsDto, @AuditContext() audit: AuditFn) {
    return ok(await this.roles.assignPermissions(id, dto.permissionIds, audit), 'دسترسی‌های نقش با موفقیت ذخیره شد')
  }
}
