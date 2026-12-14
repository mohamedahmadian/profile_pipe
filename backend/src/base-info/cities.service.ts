import { Injectable } from '@nestjs/common'
import type { Prisma } from '@prisma/client'
import { ApiException } from '../common/api-exception'
import { parsePageQuery, queryString, resolveOrderBy, toPaged, type RawQuery } from '../common/paging'
import type { AuditFn } from '../common/types'
import { PrismaService } from '../prisma/prisma.service'
import { cityInclude, toCityDto } from './base-info.mapper'
import { CityDto } from './dto/base-info.dto'

@Injectable()
export class CitiesService {
  constructor(private readonly prisma: PrismaService) {}

  /** Paged list. Query: page, pageSize, search, sortBy, sortDir, provinceId, countryId. */
  async list(rawQuery: RawQuery) {
    const query = parsePageQuery(rawQuery)
    const provinceId = queryString(rawQuery, 'provinceId')
    const countryId = queryString(rawQuery, 'countryId')

    const where: Prisma.CityWhereInput = {
      ...(provinceId ? { provinceId } : {}),
      ...(countryId ? { province: { countryId } } : {}),
      ...(query.search
        ? {
            OR: [
              { name: { contains: query.search, mode: 'insensitive' } },
              { province: { name: { contains: query.search, mode: 'insensitive' } } },
              { province: { country: { name: { contains: query.search, mode: 'insensitive' } } } },
            ],
          }
        : {}),
    }
    const orderBy = resolveOrderBy<Prisma.CityOrderByWithRelationInput>(
      query,
      {
        name: (dir) => ({ name: dir }),
        provinceName: (dir) => ({ province: { name: dir } }),
        countryName: (dir) => ({ province: { country: { name: dir } } }),
        isActive: (dir) => ({ isActive: dir }),
      },
      { name: 'asc' },
      { id: 'asc' },
    )
    const [total, cities] = await this.prisma.$transaction([
      this.prisma.city.count({ where }),
      this.prisma.city.findMany({ where, include: cityInclude, orderBy, skip: query.skip, take: query.pageSize }),
    ])
    return toPaged(cities.map(toCityDto), total, query)
  }

  async create(dto: CityDto, audit: AuditFn) {
    await this.assertProvinceExists(dto.provinceId)
    const city = await this.prisma.city.create({ data: this.toData(dto), include: cityInclude })
    audit({ summary: `ایجاد شهر «${city.name}» در استان ${city.province.name}`, entityId: city.id })
    return toCityDto(city)
  }

  async update(id: string, dto: CityDto, audit: AuditFn) {
    const existing = await this.findOrThrow(id)
    audit({ summary: `ویرایش شهر «${existing.name}»` })
    await this.assertProvinceExists(dto.provinceId)
    const city = await this.prisma.city.update({ where: { id }, data: this.toData(dto), include: cityInclude })
    return toCityDto(city)
  }

  async remove(id: string, audit: AuditFn) {
    const city = await this.findOrThrow(id)
    audit({ summary: `حذف شهر «${city.name}»` })
    await this.prisma.city.delete({ where: { id } })
  }

  private toData(dto: CityDto) {
    return { name: dto.name, provinceId: dto.provinceId, isActive: dto.isActive }
  }

  private async assertProvinceExists(provinceId: string) {
    if (!(await this.prisma.province.findUnique({ where: { id: provinceId } }))) {
      throw ApiException.validation({ provinceId: 'استان انتخاب‌شده وجود ندارد' })
    }
  }

  private async findOrThrow(id: string) {
    const city = await this.prisma.city.findUnique({ where: { id }, include: cityInclude })
    if (!city) throw new ApiException(404, 'شهر یافت نشد')
    return city
  }
}
