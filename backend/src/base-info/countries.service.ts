import { Injectable } from '@nestjs/common'
import type { Prisma } from '@prisma/client'
import { ApiException } from '../common/api-exception'
import { parsePageQuery, resolveOrderBy, toPaged, wantsPaging, type RawQuery } from '../common/paging'
import type { AuditFn } from '../common/types'
import { PrismaService } from '../prisma/prisma.service'
import { countryInclude, toCountryDto } from './base-info.mapper'
import { CountryDto } from './dto/base-info.dto'

@Injectable()
export class CountriesService {
  constructor(private readonly prisma: PrismaService) {}

  /** Without `page` returns every country (used by pickers); with `page` returns a paged result. */
  async list(rawQuery: RawQuery) {
    if (!wantsPaging(rawQuery)) {
      const countries = await this.prisma.country.findMany({ include: countryInclude, orderBy: { name: 'asc' } })
      return countries.map(toCountryDto)
    }

    const query = parsePageQuery(rawQuery)
    const where: Prisma.CountryWhereInput = query.search
      ? {
          OR: [
            { name: { contains: query.search, mode: 'insensitive' } },
            { nameEn: { contains: query.search, mode: 'insensitive' } },
            { code: { contains: query.search, mode: 'insensitive' } },
            { phoneCode: { contains: query.search } },
          ],
        }
      : {}
    const orderBy = resolveOrderBy<Prisma.CountryOrderByWithRelationInput>(
      query,
      {
        name: (dir) => ({ name: dir }),
        nameEn: (dir) => ({ nameEn: dir }),
        code: (dir) => ({ code: dir }),
        phoneCode: (dir) => ({ phoneCode: dir }),
        provinceCount: (dir) => ({ provinces: { _count: dir } }),
        isActive: (dir) => ({ isActive: dir }),
      },
      { name: 'asc' },
      { id: 'asc' },
    )
    const [total, countries] = await this.prisma.$transaction([
      this.prisma.country.count({ where }),
      this.prisma.country.findMany({ where, include: countryInclude, orderBy, skip: query.skip, take: query.pageSize }),
    ])
    return toPaged(countries.map(toCountryDto), total, query)
  }

  async create(dto: CountryDto, audit: AuditFn) {
    const country = await this.prisma.country.create({ data: this.toData(dto), include: countryInclude })
    audit({ summary: `ایجاد کشور «${country.name}»`, entityId: country.id })
    return toCountryDto(country)
  }

  async update(id: string, dto: CountryDto, audit: AuditFn) {
    const existing = await this.findOrThrow(id)
    audit({ summary: `ویرایش کشور «${existing.name}»` })
    const country = await this.prisma.country.update({
      where: { id },
      data: this.toData(dto),
      include: countryInclude,
    })
    return toCountryDto(country)
  }

  async remove(id: string, audit: AuditFn) {
    const country = await this.findOrThrow(id)
    audit({ summary: `حذف کشور «${country.name}»` })
    if (country._count.provinces > 0) {
      throw new ApiException(409, 'این کشور دارای استان است؛ ابتدا استان‌های آن را حذف کنید')
    }
    await this.prisma.country.delete({ where: { id } })
  }

  private toData(dto: CountryDto) {
    return {
      name: dto.name,
      nameEn: dto.nameEn ?? null,
      code: dto.code,
      phoneCode: dto.phoneCode ?? null,
      isActive: dto.isActive,
    }
  }

  private async findOrThrow(id: string) {
    const country = await this.prisma.country.findUnique({ where: { id }, include: countryInclude })
    if (!country) throw new ApiException(404, 'کشور یافت نشد')
    return country
  }
}
