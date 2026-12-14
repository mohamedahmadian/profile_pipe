import { Module } from '@nestjs/common'
import { CitiesController } from './cities.controller'
import { CitiesService } from './cities.service'
import { CountriesController } from './countries.controller'
import { CountriesService } from './countries.service'
import { ProvincesController } from './provinces.controller'
import { ProvincesService } from './provinces.service'

@Module({
  controllers: [CountriesController, ProvincesController, CitiesController],
  providers: [CountriesService, ProvincesService, CitiesService],
})
export class BaseInfoModule {}
