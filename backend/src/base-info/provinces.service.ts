import { Injectable } from '@nestjs/common'
import type { Prisma } from '@prisma/client'
import { ApiException } from '../common/api-exception'
import { parsePageQuery, queryString, resolveOrderBy, toPaged, wantsPaging, type RawQuery } from '../common/paging'
import type { AuditFn } from '../common/types'
import { PrismaService } from '../prisma/prisma.service'
import { provinceInclude, toProvinceDto } from './base-info.mapper'
import { ProvinceDto } from './dto/base-info.dto'

@Injectable()
export class ProvincesService {
  constructor(private readonly prisma: PrismaService) {}

  /** Optional `?countryId=`. Without `page` returns every province (pickers); with `page` a paged result. */
  async list(rawQuery: RawQuery) {
    const countryId = queryString(rawQuery, 'countryId')
    if (!wantsPaging(rawQuery)) {
      const provinces = await this.prisma.province.findMany({
        where: countryId ? { countryId } : undefined,
        include: provinceInclude,
        orderBy: [{ country: { name: 'asc' } }, { name: 'asc' }],
      })
      return provinces.map(toProvinceDto)
    }

    const query = parsePageQuery(rawQuery)
    const where: Prisma.ProvinceWhereInput = {
      ...(countryId ? { countryId } : {}),
      ...(query.search
        ? {
            OR: [
              { name: { contains: query.search, mode: 'insensitive' } },
              { country: { name: { contains: query.search, mode: 'insensitive' } } },
            ],
          }
        : {}),
    }
    const orderBy = resolveOrderBy<Prisma.ProvinceOrderByWithRelationInput>(
      query,
      {
        name: (dir) => ({ name: dir }),
        countryName: (dir) => ({ country: { name: dir } }),
        cityCount: (dir) => ({ cities: { _count: dir } }),
        isActive: (dir) => ({ isActive: dir }),
      },
      { name: 'asc' },
      { id: 'asc' },
    )
    const [total, provinces] = await this.prisma.$transaction([
      this.prisma.province.count({ where }),
      this.prisma.province.findMany({ where, include: provinceInclude, orderBy, skip: query.skip, take: query.pageSize }),
    ])
    return toPaged(provinces.map(toProvinceDto), total, query)
  }

  async create(dto: ProvinceDto, audit: AuditFn) {
    await this.assertCountryExists(dto.countryId)
    const province = await this.prisma.province.create({ data: this.toData(dto), include: provinceInclude })
    audit({ summary: `ایجاد استان «${province.name}» در ${province.country.name}`, entityId: province.id })
    return toProvinceDto(province)
  }

  async update(id: string, dto: ProvinceDto, audit: AuditFn) {
    const existing = await this.findOrThrow(id)
    audit({ summary: `ویرایش استان «${existing.name}»` })
    await this.assertCountryExists(dto.countryId)
    const province = await this.prisma.province.update({
      where: { id },
      data: this.toData(dto),
      include: provinceInclude,
    })
    return toProvinceDto(province)
  }

  async remove(id: string, audit: AuditFn) {
    const province = await this.findOrThrow(id)
    audit({ summary: `حذف استان «${province.name}»` })
    if (province._count.cities > 0) {
      throw new ApiException(409, 'این استان دارای شهر است؛ ابتدا شهرهای آن را حذف کنید')
    }
    await this.prisma.province.delete({ where: { id } })
  }

  private toData(dto: ProvinceDto) {
    return { name: dto.name, countryId: dto.countryId, isActive: dto.isActive }
  }

  private async assertCountryExists(countryId: string) {
    if (!(await this.prisma.country.findUnique({ where: { id: countryId } }))) {
      throw ApiException.validation({ countryId: 'کشور انتخاب‌شده وجود ندارد' })
    }
  }

  private async findOrThrow(id: string) {
    const province = await this.prisma.province.findUnique({ where: { id }, include: provinceInclude })
    if (!province) throw new ApiException(404, 'استان یافت نشد')
    return province
  }
}
