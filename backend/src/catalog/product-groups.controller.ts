import { Body, Controller, Delete, Get, Param, Post, Put, Query } from '@nestjs/common'
import { ok } from '../common/api-result'
import { AuditContext, RequirePermissions } from '../common/decorators'
import type { RawQuery } from '../common/paging'
import type { AuditFn } from '../common/types'
import { ProductGroupDto } from './dto/catalog.dto'
import { ProductGroupsService } from './product-groups.service'

@Controller('product-groups')
export class ProductGroupsController {
  constructor(private readonly groups: ProductGroupsService) {}

  @Get()
  @RequirePermissions('product-groups.list')
  async list(@Query() query: RawQuery) {
    return ok(await this.groups.list(query))
  }

  @Post()
  @RequirePermissions('product-groups.create')
  async create(@Body() dto: ProductGroupDto, @AuditContext() audit: AuditFn) {
    return ok(await this.groups.create(dto, audit), 'گروه کالا با موفقیت ایجاد شد')
  }

  @Put(':id')
  @RequirePermissions('product-groups.update')
  async update(@Param('id') id: string, @Body() dto: ProductGroupDto, @AuditContext() audit: AuditFn) {
    return ok(await this.groups.update(id, dto, audit), 'گروه کالا با موفقیت ویرایش شد')
  }

  @Delete(':id')
  @RequirePermissions('product-groups.delete')
  async remove(@Param('id') id: string, @AuditContext() audit: AuditFn) {
    await this.groups.remove(id, audit)
    return ok(null, 'گروه کالا با موفقیت حذف شد')
  }
}
