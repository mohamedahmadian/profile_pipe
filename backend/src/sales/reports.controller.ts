import { Controller, Get, Query } from '@nestjs/common'
import { ok } from '../common/api-result'
import { RequireAnyPermission, RequirePermissions } from '../common/decorators'
import type { RawQuery } from '../common/paging'
import { ReportsService } from './reports.service'

@Controller('reports')
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Get('summary')
  @RequirePermissions('reports.view')
  async summary(@Query() query: RawQuery) {
    return ok(await this.reports.summary(query))
  }

  @Get('customers')
  @RequirePermissions('reports.view')
  async customers(@Query() query: RawQuery) {
    return ok(await this.reports.customers(query))
  }

  @Get('payments')
  @RequirePermissions('reports.finance')
  async payments(@Query() query: RawQuery) {
    return ok(await this.reports.payments(query))
  }

  @Get('receivables')
  @RequirePermissions('reports.finance')
  async receivables() {
    return ok(await this.reports.receivables())
  }

  @Get('drivers')
  @RequirePermissions('reports.drivers')
  async drivers(@Query() query: RawQuery) {
    return ok(await this.reports.drivers(query))
  }

  @Get('vehicles')
  @RequirePermissions('reports.drivers')
  async vehicles(@Query() query: RawQuery) {
    return ok(await this.reports.vehicles(query))
  }

  @Get('weighing-daily')
  @RequirePermissions('reports.weighing')
  async weighingDaily(@Query() query: RawQuery) {
    return ok(await this.reports.weighingDaily(query))
  }

  @Get('weighing-products')
  @RequirePermissions('reports.weighing')
  async weighingProducts(@Query() query: RawQuery) {
    return ok(await this.reports.weighingProducts(query))
  }

  @Get('overview')
  @RequirePermissions('reports.management')
  async overview(@Query() query: RawQuery) {
    return ok(await this.reports.overview(query))
  }

  @Get('open-orders')
  @RequirePermissions('reports.management')
  async openOrders() {
    return ok(await this.reports.openOrders())
  }

  @Get('queues')
  @RequireAnyPermission('orders.list', 'payments.list', 'order-drivers.list', 'weighing.list')
  async queues() {
    return ok(await this.reports.queues())
  }
}
