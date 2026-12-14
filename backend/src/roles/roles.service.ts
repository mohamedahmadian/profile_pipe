import { Injectable } from '@nestjs/common'
import type { Prisma } from '@prisma/client'
import { ApiException } from '../common/api-exception'
import { parsePageQuery, resolveOrderBy, toPaged, wantsPaging, type RawQuery } from '../common/paging'
import type { AuditFn } from '../common/types'
import { PrismaService } from '../prisma/prisma.service'
import { CreateRoleDto, UpdateRoleDto } from './dto/role.dto'
import { roleInclude, toRoleDto } from './role.mapper'

@Injectable()
export class RolesService {
  constructor(private readonly prisma: PrismaService) {}

  /** Without `page` returns every role (used by pickers); with `page` returns a paged result. */
  async list(rawQuery: RawQuery) {
    if (!wantsPaging(rawQuery)) {
      const roles = await this.prisma.role.findMany({
        include: roleInclude,
        orderBy: [{ isSystem: 'desc' }, { createdAt: 'asc' }],
      })
      return roles.map(toRoleDto)
    }

    const query = parsePageQuery(rawQuery)
    const where: Prisma.RoleWhereInput = query.search
      ? {
          OR: [
            { title: { contains: query.search, mode: 'insensitive' } },
            { name: { contains: query.search, mode: 'insensitive' } },
            { description: { contains: query.search, mode: 'insensitive' } },
          ],
        }
      : {}
    const orderBy = resolveOrderBy<Prisma.RoleOrderByWithRelationInput>(
      query,
      {
        title: (dir) => ({ title: dir }),
        name: (dir) => ({ name: dir }),
        description: (dir) => ({ description: dir }),
        isSystem: (dir) => ({ isSystem: dir }),
        userCount: (dir) => ({ users: { _count: dir } }),
        permissions: (dir) => ({ permissions: { _count: dir } }),
        createdAt: (dir) => ({ createdAt: dir }),
      },
      { createdAt: 'asc' },
      { id: 'asc' },
    )
    const [total, roles] = await this.prisma.$transaction([
      this.prisma.role.count({ where }),
      this.prisma.role.findMany({ where, include: roleInclude, orderBy, skip: query.skip, take: query.pageSize }),
    ])
    return toPaged(roles.map(toRoleDto), total, query)
  }

  async get(id: string) {
    return toRoleDto(await this.findOrThrow(id))
  }

  async create(dto: CreateRoleDto, audit: AuditFn) {
    const role = await this.prisma.role.create({
      data: { name: dto.name, title: dto.title, description: dto.description || null },
      include: roleInclude,
    })
    audit({ summary: `ایجاد نقش «${role.title}» (${role.name})`, entityId: role.id })
    return toRoleDto(role)
  }

  async update(id: string, dto: UpdateRoleDto, audit: AuditFn) {
    const existing = await this.findOrThrow(id)
    audit({ summary: `ویرایش نقش «${existing.title}» (${existing.name})` })
    const role = await this.prisma.role.update({
      where: { id },
      data: { title: dto.title, description: dto.description || null },
      include: roleInclude,
    })
    return toRoleDto(role)
  }

  async remove(id: string, audit: AuditFn) {
    const role = await this.findOrThrow(id)
    audit({ summary: `حذف نقش «${role.title}» (${role.name})` })
    if (role.isSystem) throw new ApiException(400, 'نقش‌های پیش‌فرض سیستم قابل حذف نیستند')
    if (role._count.users > 0) {
      throw new ApiException(409, 'این نقش به کاربرانی اختصاص داده شده است؛ ابتدا نقش را از کاربران بردارید')
    }
    await this.prisma.role.delete({ where: { id } })
  }

  /** Replaces the full permission set of a role. */
  async assignPermissions(id: string, permissionIds: string[], audit: AuditFn) {
    const ids = [...new Set(permissionIds)]

    const role = await this.prisma.role.findUnique({ where: { id } })
    if (!role) throw new ApiException(404, 'نقش یافت نشد')
    audit({ summary: `تغییر دسترسی‌های نقش «${role.title}» (${ids.length} دسترسی)` })
    if (role.isSuperAdmin) throw new ApiException(400, 'نقش مدیر همیشه به همه دسترسی‌ها دسترسی دارد')

    const count = await this.prisma.permission.count({ where: { id: { in: ids } } })
    if (count !== ids.length) throw new ApiException(400, 'برخی از دسترسی‌های انتخاب‌شده معتبر نیستند')

    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.rolePermission.deleteMany({ where: { roleId: id } })
      await tx.rolePermission.createMany({ data: ids.map((permissionId) => ({ roleId: id, permissionId })) })
      return tx.role.findUniqueOrThrow({ where: { id }, include: roleInclude })
    })
    return toRoleDto(updated)
  }

  private async findOrThrow(id: string) {
    const role = await this.prisma.role.findUnique({ where: { id }, include: roleInclude })
    if (!role) throw new ApiException(404, 'نقش یافت نشد')
    return role
  }
}
