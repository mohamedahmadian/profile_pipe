import { Injectable } from '@nestjs/common'
import type { Prisma } from '@prisma/client'
import * as bcrypt from 'bcryptjs'
import { ApiException } from '../common/api-exception'
import { DEFAULT_USER_ROLE } from '../common/constants'
import { parsePageQuery, queryString, resolveOrderBy, toPaged, type RawQuery } from '../common/paging'
import type { AuditFn, AuthUser } from '../common/types'
import { PrismaService } from '../prisma/prisma.service'
import { SmsService } from '../sms/sms.service'
import {
  requireSmsPhone,
  resolvePassword,
  sendPasswordSms,
  type PasswordChangeResult,
  type SetPasswordDto,
} from '../common/password-change'
import { AssignRolesDto, CreateUserDto, UpdateUserDto } from './dto/user.dto'
import { toUserDto, userInclude, type UserWithRoles } from './user.mapper'

const BCRYPT_ROUNDS = 12

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sms: SmsService,
  ) {}

  /** Paged list. Query: page, pageSize, search, sortBy, sortDir, roleId. */
  async list(rawQuery: RawQuery) {
    const query = parsePageQuery(rawQuery)
    const roleId = queryString(rawQuery, 'roleId')

    const where: Prisma.UserWhereInput = {
      ...(roleId ? { roles: { some: { roleId } } } : {}),
      ...(query.search
        ? {
            OR: [
              { fullName: { contains: query.search, mode: 'insensitive' } },
              { username: { contains: query.search, mode: 'insensitive' } },
              { email: { contains: query.search, mode: 'insensitive' } },
              { phone: { contains: query.search } },
              { roles: { some: { role: { title: { contains: query.search, mode: 'insensitive' } } } } },
            ],
          }
        : {}),
    }

    const orderBy = resolveOrderBy<Prisma.UserOrderByWithRelationInput>(
      query,
      {
        fullName: (dir) => ({ fullName: dir }),
        username: (dir) => ({ username: dir }),
        email: (dir) => ({ email: dir }),
        phone: (dir) => ({ phone: dir }),
        isActive: (dir) => ({ isActive: dir }),
        createdAt: (dir) => ({ createdAt: dir }),
        roles: (dir) => ({ roles: { _count: dir } }),
      },
      { createdAt: 'desc' },
      { id: 'asc' },
    )

    const [total, users] = await this.prisma.$transaction([
      this.prisma.user.count({ where }),
      this.prisma.user.findMany({ where, include: userInclude, orderBy, skip: query.skip, take: query.pageSize }),
    ])
    return toPaged(users.map(toUserDto), total, query)
  }

  async get(id: string) {
    return toUserDto(await this.findOrThrow(id))
  }

  async create(dto: CreateUserDto, audit: AuditFn) {
    let roleIds = dto.roleIds ?? []
    if (roleIds.length === 0) {
      const defaultRole = await this.prisma.role.findUnique({ where: { name: DEFAULT_USER_ROLE } })
      if (defaultRole) roleIds = [defaultRole.id]
    }

    const user = await this.prisma.user.create({
      data: {
        username: dto.username,
        email: dto.email,
        fullName: dto.fullName,
        phone: dto.phone ?? null,
        isActive: dto.isActive,
        passwordHash: await bcrypt.hash(dto.password, BCRYPT_ROUNDS),
        roles: { create: roleIds.map((roleId) => ({ roleId })) },
      },
      include: userInclude,
    })

    audit({ summary: `ایجاد کاربر «${user.fullName}» (${user.username})`, entityId: user.id })
    return toUserDto(user)
  }

  async update(id: string, dto: UpdateUserDto, current: AuthUser, audit: AuditFn) {
    const existing = await this.findOrThrow(id)
    audit({ summary: `ویرایش کاربر «${existing.fullName}» (${existing.username})` })

    if (!dto.isActive) {
      if (existing.id === current.id) throw new ApiException(400, 'نمی‌توانید حساب کاربری خودتان را غیرفعال کنید')
      if (this.isAdminUser(existing)) await this.assertAnotherAdminExists(existing.id)
    }

    const updated = await this.prisma.user.update({
      where: { id },
      data: {
        username: dto.username,
        email: dto.email,
        fullName: dto.fullName,
        phone: dto.phone ?? null,
        isActive: dto.isActive,
        ...(dto.password ? { passwordHash: await bcrypt.hash(dto.password, BCRYPT_ROUNDS) } : {}),
      },
      include: userInclude,
    })
    return toUserDto(updated)
  }

  /** Management sets a new password (typed or generated) and may SMS it to the account's mobile number. */
  async setPassword(id: string, dto: SetPasswordDto, current: AuthUser, audit: AuditFn): Promise<PasswordChangeResult> {
    const target = await this.findOrThrow(id)
    if (this.isAdminUser(target) && !current.isAdmin) {
      throw new ApiException(403, 'فقط مدیر سیستم می‌تواند رمز عبور یک مدیر را تغییر دهد')
    }
    const phone = requireSmsPhone(dto, target.phone)
    const { password, generated } = resolvePassword(dto)

    await this.prisma.user.update({ where: { id }, data: { passwordHash: await bcrypt.hash(password, BCRYPT_ROUNDS) } })
    const sms = phone ? await sendPasswordSms(this.sms, current, target, phone, password) : null

    audit({
      summary: `تغییر رمز عبور کاربر «${target.fullName}» (${target.username}) ${generated ? 'با رمز تولیدشده' : 'با رمز دلخواه'}${
        sms ? (sms.smsStatus === 'SENT' ? ' و ارسال پیامک' : ' (ارسال پیامک ناموفق)') : ''
      }`,
      entityId: id,
    })
    return {
      generatedPassword: generated ? password : null,
      smsStatus: sms?.smsStatus ?? 'NONE',
      smsError: sms?.smsError ?? null,
    }
  }

  async remove(id: string, current: AuthUser, audit: AuditFn) {
    const existing = await this.findOrThrow(id)
    audit({
      summary: `حذف کاربر «${existing.fullName}» (${existing.username})`,
      details: {
        deletedUser: {
          username: existing.username,
          email: existing.email,
          roles: existing.roles.map((r) => r.role.name),
        },
      },
    })

    if (existing.id === current.id) throw new ApiException(400, 'نمی‌توانید حساب کاربری خودتان را حذف کنید')
    if (this.isAdminUser(existing)) await this.assertAnotherAdminExists(existing.id)

    await this.prisma.user.delete({ where: { id } })
  }

  async assignRoles(id: string, dto: AssignRolesDto, current: AuthUser, audit: AuditFn) {
    const uniqueIds = [...new Set(dto.roleIds)]

    const target = await this.findOrThrow(id)

    const roles = await this.prisma.role.findMany({ where: { id: { in: uniqueIds } } })
    if (roles.length !== uniqueIds.length) throw new ApiException(400, 'برخی از نقش‌های انتخاب‌شده معتبر نیستند')

    audit({
      summary: `تغییر نقش‌های کاربر «${target.fullName}» به: ${roles.map((r) => r.title).join('، ') || 'بدون نقش'}`,
      details: { previousRoles: target.roles.map((ur) => ur.role.name), newRoles: roles.map((r) => r.name) },
    })

    const wasAdmin = this.isAdminUser(target)
    const willBeAdmin = roles.some((r) => r.isSuperAdmin)
    if (wasAdmin && !willBeAdmin) {
      if (target.id === current.id) throw new ApiException(400, 'نمی‌توانید نقش مدیر را از خودتان بگیرید')
      await this.assertAnotherAdminExists(target.id)
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.userRole.deleteMany({ where: { userId: id } })
      await tx.userRole.createMany({ data: uniqueIds.map((roleId) => ({ userId: id, roleId })) })
      return tx.user.findUniqueOrThrow({ where: { id }, include: userInclude })
    })
    return toUserDto(updated)
  }

  private async findOrThrow(id: string) {
    const user = await this.prisma.user.findUnique({ where: { id }, include: userInclude })
    if (!user) throw new ApiException(404, 'کاربر یافت نشد')
    return user
  }

  private isAdminUser(user: UserWithRoles) {
    return user.roles.some((ur) => ur.role.isSuperAdmin)
  }

  /** Throws unless at least one other active admin would remain after the change. */
  private async assertAnotherAdminExists(excludeUserId: string) {
    const count = await this.prisma.user.count({
      where: {
        id: { not: excludeUserId },
        isActive: true,
        roles: { some: { role: { isSuperAdmin: true } } },
      },
    })
    if (count === 0) throw new ApiException(400, 'حداقل یک مدیر فعال باید در سیستم باقی بماند')
  }
}
