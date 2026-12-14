import { Body, Controller, Delete, Get, Param, Post, Put, Query } from '@nestjs/common'
import { ok } from '../common/api-result'
import { AuditContext, RequirePermissions } from '../common/decorators'
import type { RawQuery } from '../common/paging'
import type { AuditFn } from '../common/types'
import { ProvinceDto } from './dto/base-info.dto'
import { ProvincesService } from './provinces.service'

@Controller('provinces')
export class ProvincesController {
  constructor(private readonly provinces: ProvincesService) {}

  @Get()
  @RequirePermissions('provinces.list')
  async list(@Query() query: RawQuery) {
    return ok(await this.provinces.list(query))
  }

  @Post()
  @RequirePermissions('provinces.create')
  async create(@Body() dto: ProvinceDto, @AuditContext() audit: AuditFn) {
    return ok(await this.provinces.create(dto, audit), 'استان با موفقیت ایجاد شد')
  }

  @Put(':id')
  @RequirePermissions('provinces.update')
  async update(@Param('id') id: string, @Body() dto: ProvinceDto, @AuditContext() audit: AuditFn) {
    return ok(await this.provinces.update(id, dto, audit), 'استان با موفقیت ویرایش شد')
  }

  @Delete(':id')
  @RequirePermissions('provinces.delete')
  async remove(@Param('id') id: string, @AuditContext() audit: AuditFn) {
    await this.provinces.remove(id, audit)
    return ok(null, 'استان با موفقیت حذف شد')
  }
}
