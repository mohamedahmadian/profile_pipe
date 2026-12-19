import type { Prisma } from '@prisma/client'

export const countryInclude = { _count: { select: { provinces: true } } } satisfies Prisma.CountryInclude
export const provinceInclude = {
  country: { select: { id: true, name: true } },
  _count: { select: { cities: true } },
} satisfies Prisma.ProvinceInclude
export const cityInclude = {
  province: { select: { id: true, name: true, country: { select: { id: true, name: true } } } },
} satisfies Prisma.CityInclude

export function toCountryDto(c: Prisma.CountryGetPayload<{ include: typeof countryInclude }>) {
  return {
    id: c.id,
    name: c.name,
    nameEn: c.nameEn,
    code: c.code,
    phoneCode: c.phoneCode,
    isActive: c.isActive,
    provinceCount: c._count.provinces,
    createdAt: c.createdAt,
    updatedAt: c.updatedAt,
  }
}

export function toProvinceDto(p: Prisma.ProvinceGetPayload<{ include: typeof provinceInclude }>) {
  return {
    id: p.id,
    name: p.name,
    isActive: p.isActive,
    countryId: p.country.id,
    countryName: p.country.name,
    cityCount: p._count.cities,
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
  }
}

export function toVehicleTypeDto(v: {
  id: string
  name: string
  isDefault: boolean
  isActive: boolean
  createdAt: Date
  updatedAt: Date
}) {
  return {
    id: v.id,
    name: v.name,
    isDefault: v.isDefault,
    isActive: v.isActive,
    createdAt: v.createdAt,
    updatedAt: v.updatedAt,
  }
}

export function toCityDto(c: Prisma.CityGetPayload<{ include: typeof cityInclude }>) {
  return {
    id: c.id,
    name: c.name,
    isActive: c.isActive,
    provinceId: c.province.id,
    provinceName: c.province.name,
    countryId: c.province.country.id,
    countryName: c.province.country.name,
    createdAt: c.createdAt,
    updatedAt: c.updatedAt,
  }
}
