import { Body, Controller, Delete, Get, Param, Post, Put, Query } from '@nestjs/common'
import { ok } from '../common/api-result'
import { AuditContext, RequirePermissions } from '../common/decorators'
import type { RawQuery } from '../common/paging'
import type { AuditFn } from '../common/types'
import { CitiesService } from './cities.service'
import { CityDto } from './dto/base-info.dto'

@Controller('cities')
export class CitiesController {
  constructor(private readonly cities: CitiesService) {}

  @Get()
  @RequirePermissions('cities.list')
  async list(@Query() query: RawQuery) {
    return ok(await this.cities.list(query))
  }

  @Post()
  @RequirePermissions('cities.create')
  async create(@Body() dto: CityDto, @AuditContext() audit: AuditFn) {
    return ok(await this.cities.create(dto, audit), 'شهر با موفقیت ایجاد شد')
  }

  @Put(':id')
  @RequirePermissions('cities.update')
  async update(@Param('id') id: string, @Body() dto: CityDto, @AuditContext() audit: AuditFn) {
    return ok(await this.cities.update(id, dto, audit), 'شهر با موفقیت ویرایش شد')
  }

  @Delete(':id')
  @RequirePermissions('cities.delete')
  async remove(@Param('id') id: string, @AuditContext() audit: AuditFn) {
    await this.cities.remove(id, audit)
    return ok(null, 'شهر با موفقیت حذف شد')
  }
}
