import { Body, Controller, Delete, Get, Param, Post, Put, Query } from '@nestjs/common'
import { ok } from '../common/api-result'
import { AuditAction, AuditContext, CurrentUser, RequirePermissions } from '../common/decorators'
import type { RawQuery } from '../common/paging'
import type { AuditFn, AuthUser } from '../common/types'
import { PricesService } from '../catalog/prices.service'
import {
  AddOrderDriverDto,
  CancelOrderDto,
  CreateOrderDto,
  CreatePaymentDto,
  DriverInputDto,
  GatewayCallbackDto,
  GatewayPaymentDto,
} from './dto/order.dto'
import { OrdersService, type Actor } from './orders.service'
import { PortalService } from './portal.service'

const buyerActor = (user: AuthUser): Actor => ({ id: user.id, name: user.fullName, isBuyer: true })

/** Customer panel API. Every handler is scoped to the customer linked to the signed-in user. */
@Controller('portal')
export class PortalController {
  constructor(
    private readonly portal: PortalService,
    private readonly orders: OrdersService,
    private readonly prices: PricesService,
  ) {}

  @Get('me')
  @RequirePermissions('portal.access')
  async me(@CurrentUser() user: AuthUser) {
    return ok(await this.portal.me(user))
  }

  @Get('dashboard')
  @RequirePermissions('portal.access')
  async dashboard(@CurrentUser() user: AuthUser) {
    return ok(await this.portal.dashboard(user))
  }

  @Get('ledger')
  @RequirePermissions('portal.access')
  async ledger(@CurrentUser() user: AuthUser) {
    return ok(await this.portal.ledger(user))
  }

  @Get('payments')
  @RequirePermissions('portal.access')
  async payments(@CurrentUser() user: AuthUser, @Query() query: RawQuery) {
    return ok(await this.portal.listPayments(user, query))
  }

  @Get('product-groups')
  @RequirePermissions('portal.access')
  async productGroups() {
    return ok(await this.portal.productGroups())
  }

  @Get('products')
  @RequirePermissions('portal.access')
  async products(@Query() query: RawQuery) {
    return ok(await this.portal.products(query))
  }

  @Get('products/:id/history')
  @RequirePermissions('portal.access')
  async history(@Param('id') id: string, @Query() query: RawQuery) {
    return ok(await this.prices.history(id, query))
  }

  // ---------------------------------------------------------------- orders

  @Get('order-reports')
  @RequirePermissions('portal.access')
  async orderReports(@CurrentUser() user: AuthUser, @Query() query: RawQuery) {
    return ok(await this.portal.orderReports(user, query))
  }

  @Get('payment-reports')
  @RequirePermissions('portal.access')
  async paymentReports(@CurrentUser() user: AuthUser, @Query() query: RawQuery) {
    return ok(await this.portal.paymentReports(user, query))
  }

  @Get('orders')
  @RequirePermissions('portal.access')
  async orderList(@CurrentUser() user: AuthUser, @Query() query: RawQuery) {
    const customer = await this.portal.customerOf(user)
    return ok(await this.orders.list(query, customer.id))
  }

  @Get('orders/:id')
  @RequirePermissions('portal.access')
  async orderDetail(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    const customer = await this.portal.customerOf(user)
    return ok(await this.orders.detail(id, buyerActor(user), customer.id))
  }

  @Post('orders')
  @RequirePermissions('portal.access')
  @AuditAction('portal.orders.create')
  async createOrder(@CurrentUser() user: AuthUser, @Body() dto: CreateOrderDto, @AuditContext() audit: AuditFn) {
    const customer = await this.portal.customerOf(user)
    return ok(await this.orders.create(dto, buyerActor(user), customer.id, audit), 'سفارش شما ثبت شد')
  }

  @Put('orders/:id')
  @RequirePermissions('portal.access')
  @AuditAction('portal.orders.update')
  async updateOrder(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: CreateOrderDto,
    @AuditContext() audit: AuditFn,
  ) {
    const customer = await this.portal.customerOf(user)
    return ok(await this.orders.updateOrder(id, dto, buyerActor(user), customer.id, audit), 'سفارش ویرایش شد')
  }

  @Post('orders/:id/cancel')
  @RequirePermissions('portal.access')
  @AuditAction('portal.orders.cancel')
  async cancelOrder(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: CancelOrderDto,
    @AuditContext() audit: AuditFn,
  ) {
    const customer = await this.portal.customerOf(user)
    return ok(await this.orders.cancel(id, dto.reason ?? null, buyerActor(user), customer.id, audit), 'سفارش لغو شد')
  }

  @Post('orders/:id/payments')
  @RequirePermissions('portal.access')
  @AuditAction('portal.payments.create')
  async addPayment(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: CreatePaymentDto,
    @AuditContext() audit: AuditFn,
  ) {
    const customer = await this.portal.customerOf(user)
    return ok(await this.orders.addPayment(id, dto, buyerActor(user), customer.id, false, audit), 'پرداخت شما ثبت شد')
  }

  @Put('orders/:id/payments/:paymentId')
  @RequirePermissions('portal.access')
  @AuditAction('portal.payments.update')
  async updatePayment(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Param('paymentId') paymentId: string,
    @Body() dto: CreatePaymentDto,
    @AuditContext() audit: AuditFn,
  ) {
    const customer = await this.portal.customerOf(user)
    return ok(await this.orders.updatePayment(id, paymentId, dto, buyerActor(user), customer.id, audit), 'پرداخت ویرایش شد')
  }

  @Delete('orders/:id/payments/:paymentId')
  @RequirePermissions('portal.access')
  @AuditAction('portal.payments.delete')
  async removePayment(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Param('paymentId') paymentId: string,
    @AuditContext() audit: AuditFn,
  ) {
    const customer = await this.portal.customerOf(user)
    return ok(await this.orders.removePayment(id, paymentId, buyerActor(user), customer.id, audit), 'پرداخت حذف شد')
  }

  /** Opens an online payment session; the client then redirects the buyer to the returned gateway URL. */
  @Post('orders/:id/payments/gateway')
  @RequirePermissions('portal.access')
  @AuditAction('portal.payments.gateway-start')
  async startGatewayPayment(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: GatewayPaymentDto,
    @AuditContext() audit: AuditFn,
  ) {
    const customer = await this.portal.customerOf(user)
    return ok(await this.orders.startGatewayPayment(id, dto, customer.id, audit), 'در حال انتقال به درگاه پرداخت...')
  }

  /** Called by the callback page with the `Authority` and `Status` the gateway returned. */
  @Post('payments/gateway/verify')
  @RequirePermissions('portal.access')
  @AuditAction('portal.payments.gateway-verify')
  async verifyGatewayPayment(@CurrentUser() user: AuthUser, @Body() dto: GatewayCallbackDto, @AuditContext() audit: AuditFn) {
    const customer = await this.portal.customerOf(user)
    const result = await this.orders.completeGatewayPayment(dto, buyerActor(user), customer.id, audit)
    return ok(result, result.message)
  }

  @Post('orders/:id/drivers')
  @RequirePermissions('portal.access')
  @AuditAction('portal.order-drivers.create')
  async addOrderDriver(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: AddOrderDriverDto,
    @AuditContext() audit: AuditFn,
  ) {
    const customer = await this.portal.customerOf(user)
    return ok(await this.orders.addOrderDriver(id, dto, buyerActor(user), customer.id, audit), 'راننده ثبت شد')
  }

  @Put('orders/:id/drivers/:orderDriverId')
  @RequirePermissions('portal.access')
  @AuditAction('portal.order-drivers.update')
  async updateOrderDriver(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Param('orderDriverId') orderDriverId: string,
    @Body() dto: DriverInputDto,
    @AuditContext() audit: AuditFn,
  ) {
    const customer = await this.portal.customerOf(user)
    return ok(await this.orders.updateOrderDriver(id, orderDriverId, dto, buyerActor(user), customer.id, audit), 'راننده ویرایش شد')
  }

  @Delete('orders/:id/drivers/:orderDriverId')
  @RequirePermissions('portal.access')
  @AuditAction('portal.order-drivers.remove')
  async removeOrderDriver(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Param('orderDriverId') orderDriverId: string,
    @AuditContext() audit: AuditFn,
  ) {
    const customer = await this.portal.customerOf(user)
    return ok(await this.orders.removeOrderDriver(id, orderDriverId, buyerActor(user), customer.id, audit), 'راننده حذف شد')
  }

  // ---------------------------------------------------------------- my drivers

  @Get('driver-reports')
  @RequirePermissions('portal.access')
  async driverReports(@CurrentUser() user: AuthUser, @Query() query: RawQuery) {
    return ok(await this.portal.driverReports(user, query))
  }

  @Get('drivers')
  @RequirePermissions('portal.access')
  async drivers(@CurrentUser() user: AuthUser) {
    return ok(await this.portal.listDrivers(user))
  }

  @Get('drivers/:id/orders')
  @RequirePermissions('portal.access')
  async driverOrders(@CurrentUser() user: AuthUser, @Param('id') id: string, @Query() query: RawQuery) {
    const driver = await this.portal.getDriver(user, id)
    const customer = await this.portal.customerOf(user)
    return ok(await this.orders.list({ ...query, driverId: driver.id }, customer.id))
  }

  @Get('drivers/:id')
  @RequirePermissions('portal.access')
  async driver(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return ok(await this.portal.getDriver(user, id))
  }

  @Post('drivers')
  @RequirePermissions('portal.access')
  @AuditAction('portal.drivers.create')
  async createDriver(@CurrentUser() user: AuthUser, @Body() dto: DriverInputDto, @AuditContext() audit: AuditFn) {
    return ok(await this.portal.createDriver(user, dto, audit), 'راننده اضافه شد')
  }

  @Put('drivers/:id')
  @RequirePermissions('portal.access')
  @AuditAction('portal.drivers.update')
  async updateDriver(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: DriverInputDto,
    @AuditContext() audit: AuditFn,
  ) {
    return ok(await this.portal.updateDriver(user, id, dto, audit), 'راننده ویرایش شد')
  }

  @Delete('drivers/:id')
  @RequirePermissions('portal.access')
  @AuditAction('portal.drivers.delete')
  async removeDriver(@CurrentUser() user: AuthUser, @Param('id') id: string, @AuditContext() audit: AuditFn) {
    await this.portal.removeDriver(user, id, audit)
    return ok(null, 'راننده حذف شد')
  }
}
