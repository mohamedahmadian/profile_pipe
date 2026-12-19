import { Body, Controller, Delete, Get, Param, Post, Put, Query } from '@nestjs/common'
import { ok } from '../common/api-result'
import {
  AuditAction,
  AuditContext,
  Authenticated,
  CurrentUser,
  RequireAnyPermission,
  RequirePermissions,
} from '../common/decorators'
import type { RawQuery } from '../common/paging'
import type { AuditFn, AuthUser } from '../common/types'
import {
  AddOrderDriverDto,
  CancelOrderDto,
  CreateOrderDto,
  CreatePaymentDto,
  DriverInputDto,
  OrderNotesDto,
  RecordWeighingDto,
  ReleaseExitDto,
  RemittanceDto,
  ReviewDto,
  UpdateOrderItemsDto,
} from './dto/order.dto'
import { SalesSettingsDto } from './dto/sales-settings.dto'
import { OrdersService, type Actor } from './orders.service'
import { SalesSettingsService } from './sales-settings.service'

export const staffActor = (user: AuthUser): Actor => ({ id: user.id, name: user.fullName, isBuyer: false })

/** Staff-side order workflow (sales, finance, drivers unit, weighbridge, management). */
@Controller()
export class OrdersController {
  constructor(
    private readonly orders: OrdersService,
    private readonly settings: SalesSettingsService,
  ) {}

  // ---------------------------------------------------------------- orders

  @Get('orders')
  @RequirePermissions('orders.list')
  async list(@Query() query: RawQuery) {
    return ok(await this.orders.list(query))
  }

  @Get('orders/:id')
  @RequirePermissions('orders.view')
  async detail(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return ok(await this.orders.detail(id, staffActor(user)))
  }

  @Post('orders')
  @RequirePermissions('orders.create')
  @AuditAction('orders.create')
  async create(@Body() dto: CreateOrderDto, @CurrentUser() user: AuthUser, @AuditContext() audit: AuditFn) {
    return ok(await this.orders.create(dto, staffActor(user), undefined, audit), 'سفارش با موفقیت ثبت شد')
  }

  @Put('orders/:id/items')
  @RequirePermissions('orders.update')
  @AuditAction('orders.update')
  async updateItems(
    @Param('id') id: string,
    @Body() dto: UpdateOrderItemsDto,
    @CurrentUser() user: AuthUser,
    @AuditContext() audit: AuditFn,
  ) {
    return ok(await this.orders.updateItems(id, dto, staffActor(user), audit), 'وزن تقریبی اصلاح شد')
  }

  @Put('orders/:id/notes')
  @RequireAnyPermission('payments.review', 'orders.finalize')
  @AuditAction('orders.notes')
  async notes(
    @Param('id') id: string,
    @Body() dto: OrderNotesDto,
    @CurrentUser() user: AuthUser,
    @AuditContext() audit: AuditFn,
  ) {
    return ok(await this.orders.updateNotes(id, dto, staffActor(user), audit), 'یادداشت ثبت شد')
  }

  @Post('orders/:id/cancel')
  @RequirePermissions('orders.cancel')
  @AuditAction('orders.cancel')
  async cancel(
    @Param('id') id: string,
    @Body() dto: CancelOrderDto,
    @CurrentUser() user: AuthUser,
    @AuditContext() audit: AuditFn,
  ) {
    return ok(await this.orders.cancel(id, dto.reason ?? null, staffActor(user), undefined, audit), 'سفارش لغو شد')
  }

  @Put('orders/:id/remittance')
  @RequirePermissions('orders.remittance')
  @AuditAction('orders.remittance')
  async remittance(
    @Param('id') id: string,
    @Body() dto: RemittanceDto,
    @CurrentUser() user: AuthUser,
    @AuditContext() audit: AuditFn,
  ) {
    return ok(await this.orders.updateRemittance(id, dto.number, staffActor(user), audit), 'شماره حواله ویرایش شد')
  }

  // ---------------------------------------------------------------- payments

  @Get('payments')
  @RequirePermissions('payments.list')
  async payments(@Query() query: RawQuery) {
    return ok(await this.orders.listPayments(query))
  }

  @Post('orders/:id/payments')
  @RequirePermissions('payments.create')
  @AuditAction('payments.create')
  async addPayment(
    @Param('id') id: string,
    @Body() dto: CreatePaymentDto,
    @CurrentUser() user: AuthUser,
    @AuditContext() audit: AuditFn,
  ) {
    const canApprove = user.isAdmin || user.permissions.includes('payments.review')
    return ok(await this.orders.addPayment(id, dto, staffActor(user), undefined, canApprove, audit), 'پرداخت ثبت شد')
  }

  @Put('orders/:id/payments/:paymentId')
  @RequirePermissions('payments.create')
  @AuditAction('payments.update')
  async updatePayment(
    @Param('id') id: string,
    @Param('paymentId') paymentId: string,
    @Body() dto: CreatePaymentDto,
    @CurrentUser() user: AuthUser,
    @AuditContext() audit: AuditFn,
  ) {
    return ok(await this.orders.updatePayment(id, paymentId, dto, staffActor(user), undefined, audit), 'پرداخت ویرایش شد')
  }

  @Delete('orders/:id/payments/:paymentId')
  @RequirePermissions('payments.create')
  @AuditAction('payments.delete')
  async removePayment(
    @Param('id') id: string,
    @Param('paymentId') paymentId: string,
    @CurrentUser() user: AuthUser,
    @AuditContext() audit: AuditFn,
  ) {
    return ok(await this.orders.removePayment(id, paymentId, staffActor(user), undefined, audit), 'پرداخت حذف شد')
  }

  @Post('payments/:id/approve')
  @RequirePermissions('payments.review')
  @AuditAction('payments.approve')
  async approvePayment(
    @Param('id') id: string,
    @Body() dto: ReviewDto,
    @CurrentUser() user: AuthUser,
    @AuditContext() audit: AuditFn,
  ) {
    return ok(await this.orders.reviewPayment(id, true, dto.note ?? null, staffActor(user), audit), 'پرداخت تایید شد')
  }

  @Post('payments/:id/reject')
  @RequirePermissions('payments.review')
  @AuditAction('payments.reject')
  async rejectPayment(
    @Param('id') id: string,
    @Body() dto: ReviewDto,
    @CurrentUser() user: AuthUser,
    @AuditContext() audit: AuditFn,
  ) {
    return ok(await this.orders.reviewPayment(id, false, dto.note ?? null, staffActor(user), audit), 'پرداخت رد شد')
  }

  @Post('payments/:id/revoke')
  @RequirePermissions('payments.review')
  @AuditAction('payments.revoke')
  async revokePayment(
    @Param('id') id: string,
    @Body() dto: ReviewDto,
    @CurrentUser() user: AuthUser,
    @AuditContext() audit: AuditFn,
  ) {
    return ok(await this.orders.reviewPayment(id, false, dto.note ?? null, staffActor(user), audit), 'تایید پرداخت لغو شد')
  }

  // ---------------------------------------------------------------- drivers

  @Get('order-drivers')
  @RequirePermissions('order-drivers.list')
  async drivers(@Query() query: RawQuery) {
    return ok(await this.orders.listOrderDrivers(query))
  }

  @Get('drivers')
  @RequirePermissions('order-drivers.create')
  async savedDrivers(@Query() query: RawQuery) {
    return ok(await this.orders.searchSavedDrivers(query))
  }

  @Post('orders/:id/drivers')
  @RequirePermissions('order-drivers.create')
  @AuditAction('order-drivers.create')
  async addDriver(
    @Param('id') id: string,
    @Body() dto: AddOrderDriverDto,
    @CurrentUser() user: AuthUser,
    @AuditContext() audit: AuditFn,
  ) {
    return ok(await this.orders.addOrderDriver(id, dto, staffActor(user), undefined, audit), 'راننده ثبت شد')
  }

  @Put('orders/:id/drivers/:orderDriverId')
  @RequirePermissions('order-drivers.create')
  @AuditAction('order-drivers.update')
  async updateDriver(
    @Param('id') id: string,
    @Param('orderDriverId') orderDriverId: string,
    @Body() dto: DriverInputDto,
    @CurrentUser() user: AuthUser,
    @AuditContext() audit: AuditFn,
  ) {
    return ok(await this.orders.updateOrderDriver(id, orderDriverId, dto, staffActor(user), undefined, audit), 'راننده ویرایش شد')
  }

  @Delete('orders/:id/drivers/:orderDriverId')
  @RequirePermissions('order-drivers.review')
  @AuditAction('order-drivers.remove')
  async removeDriver(
    @Param('id') id: string,
    @Param('orderDriverId') orderDriverId: string,
    @CurrentUser() user: AuthUser,
    @AuditContext() audit: AuditFn,
  ) {
    return ok(await this.orders.removeOrderDriver(id, orderDriverId, staffActor(user), undefined, audit), 'راننده حذف شد')
  }

  @Post('order-drivers/:id/approve')
  @RequirePermissions('order-drivers.review')
  @AuditAction('order-drivers.approve')
  async approveDriver(
    @Param('id') id: string,
    @Body() dto: ReviewDto,
    @CurrentUser() user: AuthUser,
    @AuditContext() audit: AuditFn,
  ) {
    return ok(await this.orders.reviewOrderDriver(id, true, dto.note ?? null, staffActor(user), audit), 'راننده تایید شد')
  }

  @Post('order-drivers/:id/reject')
  @RequirePermissions('order-drivers.review')
  @AuditAction('order-drivers.reject')
  async rejectDriver(
    @Param('id') id: string,
    @Body() dto: ReviewDto,
    @CurrentUser() user: AuthUser,
    @AuditContext() audit: AuditFn,
  ) {
    return ok(await this.orders.reviewOrderDriver(id, false, dto.note ?? null, staffActor(user), audit), 'راننده رد شد')
  }

  // ---------------------------------------------------------------- weighing & settlement

  @Post('orders/:id/weighings')
  @RequirePermissions('weighing.record')
  @AuditAction('weighing.record')
  async weigh(
    @Param('id') id: string,
    @Body() dto: RecordWeighingDto,
    @CurrentUser() user: AuthUser,
    @AuditContext() audit: AuditFn,
  ) {
    return ok(await this.orders.recordWeighing(id, dto, staffActor(user), audit), 'وزن ثبت شد')
  }

  @Delete('orders/:id/weighings/:orderItemId')
  @RequirePermissions('weighing.record')
  @AuditAction('weighing.remove')
  async removeWeighing(
    @Param('id') id: string,
    @Param('orderItemId') orderItemId: string,
    @CurrentUser() user: AuthUser,
    @AuditContext() audit: AuditFn,
  ) {
    return ok(await this.orders.removeWeighing(id, orderItemId, staffActor(user), audit), 'وزن حذف شد')
  }

  @Post('orders/:id/finalize')
  @RequirePermissions('orders.finalize')
  @AuditAction('orders.finalize')
  async finalize(
    @Param('id') id: string,
    @CurrentUser() user: AuthUser,
    @AuditContext() audit: AuditFn,
  ) {
    return ok(await this.orders.finalize(id, staffActor(user), audit), 'وزن و مبلغ نهایی ثبت شد')
  }

  @Post('orders/:id/release-exit')
  @RequirePermissions('orders.release')
  @AuditAction('orders.release')
  async release(
    @Param('id') id: string,
    @Body() dto: ReleaseExitDto,
    @CurrentUser() user: AuthUser,
    @AuditContext() audit: AuditFn,
  ) {
    return ok(await this.orders.releaseExit(id, dto.reason, staffActor(user), audit), 'مجوز خروج صادر شد')
  }

  @Post('orders/:id/complete')
  @RequirePermissions('orders.complete')
  @AuditAction('orders.complete')
  async complete(@Param('id') id: string, @CurrentUser() user: AuthUser, @AuditContext() audit: AuditFn) {
    return ok(await this.orders.complete(id, staffActor(user), audit), 'سفارش تکمیل شد')
  }

  // ---------------------------------------------------------------- ledger & settings

  @Get('ledger/:customerId')
  @RequirePermissions('customers.ledger')
  async ledger(@Param('customerId') customerId: string) {
    return ok(await this.orders.customerLedger(customerId))
  }

  /** Seller / bank info and VAT: needed by print pages and the payment screen of every signed-in user. */
  @Get('sales/info')
  @Authenticated()
  async info() {
    return ok(await this.settings.getInfo())
  }

  @Get('sales-settings')
  @RequirePermissions('sales.settings')
  async getSettings() {
    return ok(await this.settings.get())
  }

  @Put('sales-settings')
  @RequirePermissions('sales.settings')
  @AuditAction('sales-settings.update')
  async saveSettings(@Body() dto: SalesSettingsDto, @AuditContext() audit: AuditFn) {
    return ok(await this.settings.save(dto, audit), 'تنظیمات فروش ذخیره شد')
  }
}
