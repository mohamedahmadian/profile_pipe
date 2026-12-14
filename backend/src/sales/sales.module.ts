import { Module } from '@nestjs/common'
import { CatalogModule } from '../catalog/catalog.module'
import { GatewayModule } from '../gateway/gateway.module'
import { SmsModule } from '../sms/sms.module'
import { OrderNotifierService } from './order-notifier.service'
import { OrdersController } from './orders.controller'
import { OrdersService } from './orders.service'
import { PortalController } from './portal.controller'
import { PortalService } from './portal.service'
import { ReportsController } from './reports.controller'
import { ReportsService } from './reports.service'
import { SalesSettingsService } from './sales-settings.service'

@Module({
  imports: [CatalogModule, SmsModule, GatewayModule],
  controllers: [OrdersController, PortalController, ReportsController],
  providers: [OrdersService, PortalService, OrderNotifierService, SalesSettingsService, ReportsService],
})
export class SalesModule {}
