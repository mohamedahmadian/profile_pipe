import { Injectable } from '@nestjs/common'
import type { Prisma } from '@prisma/client'
import { ApiException } from '../common/api-exception'
import { parsePageQuery, resolveOrderBy, toPaged, wantsPaging, type RawQuery } from '../common/paging'
import type { AuditFn, AuthUser } from '../common/types'
import { PrismaService } from '../prisma/prisma.service'
import { toVehicleTypeDto } from './base-info.mapper'
import { VehicleTypeDto } from './dto/base-info.dto'

@Injectable()
export class VehicleTypesService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Without `page` returns the active types (driver-form pickers).
   * With `page` returns the admin table; callers without `vehicle-types.list` still only see active types.
   */
  async list(rawQuery: RawQuery, user: AuthUser) {
    if (!wantsPaging(rawQuery)) return this.listActive()
    const canManage = user.isAdmin || user.permissions.includes('vehicle-types.list')
    if (!canManage) return this.listActive()

    const query = parsePageQuery(rawQuery)
    const where: Prisma.VehicleTypeWhereInput = query.search
      ? { name: { contains: query.search, mode: 'insensitive' } }
      : {}
    const orderBy = resolveOrderBy<Prisma.VehicleTypeOrderByWithRelationInput>(
      query,
      {
        name: (dir) => ({ name: dir }),
        isDefault: (dir) => ({ isDefault: dir }),
        isActive: (dir) => ({ isActive: dir }),
      },
      { name: 'asc' },
      { id: 'asc' },
    )
    const [total, types] = await this.prisma.$transaction([
      this.prisma.vehicleType.count({ where }),
      this.prisma.vehicleType.findMany({ where, orderBy, skip: query.skip, take: query.pageSize }),
    ])
    return toPaged(types.map(toVehicleTypeDto), total, query)
  }

  async listActive() {
    const types = await this.prisma.vehicleType.findMany({
      where: { isActive: true },
      orderBy: [{ isDefault: 'desc' }, { name: 'asc' }],
    })
    return types.map(toVehicleTypeDto)
  }

  async create(dto: VehicleTypeDto, audit: AuditFn) {
    const count = await this.prisma.vehicleType.count()
    const isDefault = dto.isDefault || count === 0
    const isActive = isDefault ? true : dto.isActive
    const type = await this.prisma.$transaction(async (tx) => {
      if (isDefault) await tx.vehicleType.updateMany({ data: { isDefault: false } })
      return tx.vehicleType.create({ data: { name: dto.name, isDefault, isActive } })
    })
    audit({ summary: `ایجاد نوع خودرو «${type.name}»`, entityId: type.id })
    return toVehicleTypeDto(type)
  }

  async update(id: string, dto: VehicleTypeDto, audit: AuditFn) {
    const existing = await this.findOrThrow(id)
    audit({ summary: `ویرایش نوع خودرو «${existing.name}»` })
    if (existing.isDefault && !dto.isDefault) {
      throw new ApiException(409, 'یک نوع خودرو باید پیش‌فرض باشد؛ ابتدا نوع دیگری را پیش‌فرض کنید')
    }
    if (existing.isDefault && !dto.isActive) {
      throw new ApiException(409, 'نوع خودروی پیش‌فرض را نمی‌توان غیرفعال کرد')
    }
    const isDefault = dto.isDefault || existing.isDefault
    const isActive = isDefault ? true : dto.isActive
    const type = await this.prisma.$transaction(async (tx) => {
      if (isDefault) await tx.vehicleType.updateMany({ where: { id: { not: id } }, data: { isDefault: false } })
      return tx.vehicleType.update({ where: { id }, data: { name: dto.name, isDefault, isActive } })
    })
    return toVehicleTypeDto(type)
  }

  async remove(id: string, audit: AuditFn) {
    const type = await this.findOrThrow(id)
    audit({ summary: `حذف نوع خودرو «${type.name}»` })
    if (type.isDefault) throw new ApiException(409, 'نوع خودروی پیش‌فرض قابل حذف نیست؛ ابتدا نوع دیگری را پیش‌فرض کنید')
    await this.prisma.vehicleType.delete({ where: { id } })
  }

  private async findOrThrow(id: string) {
    const type = await this.prisma.vehicleType.findUnique({ where: { id } })
    if (!type) throw new ApiException(404, 'نوع خودرو یافت نشد')
    return type
  }
}
