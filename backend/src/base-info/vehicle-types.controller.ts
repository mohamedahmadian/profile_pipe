import { Body, Controller, Delete, Get, Param, Post, Put, Query } from '@nestjs/common'
import { ok } from '../common/api-result'
import { AuditContext, CurrentUser, RequireAnyPermission, RequirePermissions } from '../common/decorators'
import type { RawQuery } from '../common/paging'
import type { AuditFn, AuthUser } from '../common/types'
import { VehicleTypeDto } from './dto/base-info.dto'
import { VehicleTypesService } from './vehicle-types.service'

@Controller('vehicle-types')
export class VehicleTypesController {
  constructor(private readonly vehicleTypes: VehicleTypesService) {}

  @Get()
  @RequireAnyPermission('vehicle-types.list', 'order-drivers.create', 'portal.access')
  async list(@Query() query: RawQuery, @CurrentUser() user: AuthUser) {
    return ok(await this.vehicleTypes.list(query, user))
  }

  @Post()
  @RequirePermissions('vehicle-types.create')
  async create(@Body() dto: VehicleTypeDto, @AuditContext() audit: AuditFn) {
    return ok(await this.vehicleTypes.create(dto, audit), 'نوع خودرو با موفقیت ایجاد شد')
  }

  @Put(':id')
  @RequirePermissions('vehicle-types.update')
  async update(@Param('id') id: string, @Body() dto: VehicleTypeDto, @AuditContext() audit: AuditFn) {
    return ok(await this.vehicleTypes.update(id, dto, audit), 'نوع خودرو با موفقیت ویرایش شد')
  }

  @Delete(':id')
  @RequirePermissions('vehicle-types.delete')
  async remove(@Param('id') id: string, @AuditContext() audit: AuditFn) {
    await this.vehicleTypes.remove(id, audit)
    return ok(null, 'نوع خودرو با موفقیت حذف شد')
  }
}
