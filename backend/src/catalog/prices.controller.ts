import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common'
import { ok } from '../common/api-result'
import { AuditAction, AuditContext, CurrentUser, RequirePermissions } from '../common/decorators'
import type { RawQuery } from '../common/paging'
import type { AuditFn, AuthUser } from '../common/types'
import { GroupPriceDto, ProductPriceDto } from './dto/catalog.dto'
import { PricesService } from './prices.service'
import { ProductsService } from './products.service'

@Controller('prices')
export class PricesController {
  constructor(
    private readonly prices: PricesService,
    private readonly products: ProductsService,
  ) {}

  /** Active products with their current price (optional `?groupId=` and the standard paging / search query). */
  @Get()
  @RequirePermissions('prices.list')
  async list(@Query() query: RawQuery) {
    return ok(await this.products.list(query, { activeOnly: true }))
  }

  @Get('history/:productId')
  @RequirePermissions('prices.list')
  async history(@Param('productId') productId: string, @Query() query: RawQuery) {
    return ok(await this.prices.history(productId, query))
  }

  @Post('group')
  @AuditAction('prices.group')
  @RequirePermissions('prices.create')
  async setGroupPrice(@Body() dto: GroupPriceDto, @CurrentUser() user: AuthUser, @AuditContext() audit: AuditFn) {
    await this.prices.setGroupPrice(dto, user.id, audit)
    return ok(null, 'قیمت گروه با موفقیت ثبت شد')
  }

  @Post('product')
  @AuditAction('prices.product')
  @RequirePermissions('prices.create')
  async setProductPrice(@Body() dto: ProductPriceDto, @CurrentUser() user: AuthUser, @AuditContext() audit: AuditFn) {
    await this.prices.setProductPrice(dto, user.id, audit)
    return ok(null, dto.pricePerKg ? 'قیمت کالا با موفقیت ثبت شد' : 'قیمت اختصاصی کالا حذف شد')
  }
}
