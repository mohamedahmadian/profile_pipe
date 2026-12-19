import { Module } from '@nestjs/common'
import { CitiesController } from './cities.controller'
import { CitiesService } from './cities.service'
import { CountriesController } from './countries.controller'
import { CountriesService } from './countries.service'
import { ProvincesController } from './provinces.controller'
import { ProvincesService } from './provinces.service'
import { VehicleTypesController } from './vehicle-types.controller'
import { VehicleTypesService } from './vehicle-types.service'

@Module({
  controllers: [CountriesController, ProvincesController, CitiesController, VehicleTypesController],
  providers: [CountriesService, ProvincesService, CitiesService, VehicleTypesService],
})
export class BaseInfoModule {}
