import { Body, Controller, Delete, Get, Param, Post, Put, Query } from '@nestjs/common'
import { ok } from '../common/api-result'
import { AuditContext, RequirePermissions } from '../common/decorators'
import type { RawQuery } from '../common/paging'
import type { AuditFn } from '../common/types'
import { CountriesService } from './countries.service'
import { CountryDto } from './dto/base-info.dto'

@Controller('countries')
export class CountriesController {
  constructor(private readonly countries: CountriesService) {}

  @Get()
  @RequirePermissions('countries.list')
  async list(@Query() query: RawQuery) {
    return ok(await this.countries.list(query))
  }

  @Post()
  @RequirePermissions('countries.create')
  async create(@Body() dto: CountryDto, @AuditContext() audit: AuditFn) {
    return ok(await this.countries.create(dto, audit), 'کشور با موفقیت ایجاد شد')
  }

  @Put(':id')
  @RequirePermissions('countries.update')
  async update(@Param('id') id: string, @Body() dto: CountryDto, @AuditContext() audit: AuditFn) {
    return ok(await this.countries.update(id, dto, audit), 'کشور با موفقیت ویرایش شد')
  }

  @Delete(':id')
  @RequirePermissions('countries.delete')
  async remove(@Param('id') id: string, @AuditContext() audit: AuditFn) {
    await this.countries.remove(id, audit)
    return ok(null, 'کشور با موفقیت حذف شد')
  }
}
