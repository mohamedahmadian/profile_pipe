import { Module } from '@nestjs/common'
import { FilesModule } from '../files/files.module'
import { PricesController } from './prices.controller'
import { PricesService } from './prices.service'
import { ProductGroupsController } from './product-groups.controller'
import { ProductGroupsService } from './product-groups.service'
import { ProductsController } from './products.controller'
import { ProductsService } from './products.service'

@Module({
  imports: [FilesModule],
  controllers: [ProductGroupsController, ProductsController, PricesController],
  providers: [ProductGroupsService, ProductsService, PricesService],
  exports: [PricesService],
})
export class CatalogModule {}
