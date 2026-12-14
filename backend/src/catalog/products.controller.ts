import { Body, Controller, Delete, Get, Param, Post, Put, Query } from '@nestjs/common'
import { ok } from '../common/api-result'
import { AuditContext, RequirePermissions } from '../common/decorators'
import type { RawQuery } from '../common/paging'
import type { AuditFn } from '../common/types'
import { ProductDto } from './dto/catalog.dto'
import { ProductsService } from './products.service'

@Controller('products')
export class ProductsController {
  constructor(private readonly products: ProductsService) {}

  @Get()
  @RequirePermissions('products.list')
  async list(@Query() query: RawQuery) {
    return ok(await this.products.list(query))
  }

  @Post()
  @RequirePermissions('products.create')
  async create(@Body() dto: ProductDto, @AuditContext() audit: AuditFn) {
    return ok(await this.products.create(dto, audit), 'کالا با موفقیت ایجاد شد')
  }

  @Put(':id')
  @RequirePermissions('products.update')
  async update(@Param('id') id: string, @Body() dto: ProductDto, @AuditContext() audit: AuditFn) {
    return ok(await this.products.update(id, dto, audit), 'کالا با موفقیت ویرایش شد')
  }

  @Delete(':id')
  @RequirePermissions('products.delete')
  async remove(@Param('id') id: string, @AuditContext() audit: AuditFn) {
    await this.products.remove(id, audit)
    return ok(null, 'کالا با موفقیت حذف شد')
  }
}
