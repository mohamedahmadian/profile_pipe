import { randomBytes } from 'node:crypto'
import { Injectable } from '@nestjs/common'
import type { Customer, Prisma } from '@prisma/client'
import * as bcrypt from 'bcryptjs'
import { ApiException } from '../common/api-exception'
import { parsePageQuery, queryString, resolveOrderBy, toPaged, wantsPaging, type RawQuery } from '../common/paging'
import type { AuditFn, AuthUser } from '../common/types'
import {
  requireSmsPhone,
  resolvePassword,
  sendPasswordSms,
  type PasswordChangeResult,
  type SetPasswordDto,
} from '../common/password-change'
import { PrismaService } from '../prisma/prisma.service'
import { SmsService } from '../sms/sms.service'
import { normalizePhone } from '../sms/phone'
import { toCustomerDto } from './customer.mapper'
import { CustomerDto, type CustomerTypeValue } from './dto/customer.dto'

const loginEmail = (phone: string) => `${phone}@customer.local`

@Injectable()
export class CustomersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sms: SmsService,
  ) {}

  /** Optional `?type=REAL|LEGAL`. Without `page` returns every customer (pickers); with `page` a paged result. */
  async list(rawQuery: RawQuery) {
    const type = queryString(rawQuery, 'type')
    const base: Prisma.CustomerWhereInput = type === 'REAL' || type === 'LEGAL' ? { type } : {}

    if (!wantsPaging(rawQuery)) {
      const customers = await this.prisma.customer.findMany({ where: base, orderBy: { name: 'asc' } })
      return customers.map(toCustomerDto)
    }

    const query = parsePageQuery(rawQuery)
    const where: Prisma.CustomerWhereInput = {
      ...base,
      ...(query.search
        ? {
            OR: [
              { name: { contains: query.search, mode: 'insensitive' } },
              { nationalId: { contains: query.search } },
              { phone: { contains: query.search } },
              { economicCode: { contains: query.search } },
            ],
          }
        : {}),
    }
    const orderBy = resolveOrderBy<Prisma.CustomerOrderByWithRelationInput>(
      query,
      {
        name: (dir) => ({ name: dir }),
        type: (dir) => ({ type: dir }),
        nationalId: (dir) => ({ nationalId: dir }),
        phone: (dir) => ({ phone: dir }),
        isActive: (dir) => ({ isActive: dir }),
        createdAt: (dir) => ({ createdAt: dir }),
      },
      { createdAt: 'desc' },
      { id: 'asc' },
    )
    const [total, customers] = await this.prisma.$transaction([
      this.prisma.customer.count({ where }),
      this.prisma.customer.findMany({ where, orderBy, skip: query.skip, take: query.pageSize }),
    ])
    return toPaged(customers.map(toCustomerDto), total, query)
  }

  /**
   * Every new customer also gets a panel login (username = mobile number). Without a password the account gets a random
   * one nobody knows; the customer sets their own through "forgot password" (SMS code) on the login page.
   * A password may only be set by someone who holds `customers.account`.
   */
  async create(dto: CustomerDto, actor: AuthUser, audit: AuditFn) {
    const { password, ...fields } = dto
    const data = this.toData(fields)
    const explicitPassword = password ? password : null
    if (explicitPassword && !actor.isAdmin && !actor.permissions.includes('customers.account')) {
      throw new ApiException(403, 'شما اجازه تعیین رمز عبور برای مشتری را ندارید')
    }
    const role = await this.customerRole()
    if (!role && explicitPassword) throw this.missingRole()

    const { customer, hasAccount } = await this.prisma.$transaction(async (tx) => {
      const taken = role ? await this.findTakenLogin(tx, data.phone) : null
      if (taken && explicitPassword) throw new ApiException(409, 'کاربری با این شماره موبایل قبلاً ثبت شده است')

      const created = await tx.customer.create({ data })
      if (!role || taken) return { customer: created, hasAccount: false }
      const withLogin = await this.createLogin(tx, created, explicitPassword ?? randomBytes(24).toString('base64url'), role.id)
      return { customer: withLogin, hasAccount: true }
    })

    audit({
      summary: `ایجاد مشتری «${customer.name}»${hasAccount ? ' همراه با حساب کاربری' : ''}`,
      entityId: customer.id,
    })
    return toCustomerDto(customer)
  }

  /**
   * Self-registration from the login page (the mobile number must already be verified by the caller).
   * Creates the customer and its panel login (username = mobile number) and returns the new user id.
   */
  async register(input: { type: CustomerTypeValue; name: string; phone: string; password: string }) {
    const role = await this.customerRole()
    if (!role) throw this.missingRole()
    const data = this.toData({ type: input.type, name: input.name, phone: input.phone, isActive: true })

    return this.prisma.$transaction(async (tx) => {
      if (await this.findTakenLogin(tx, data.phone)) {
        throw new ApiException(409, 'کاربری با این شماره موبایل قبلاً ثبت شده است؛ وارد شوید یا رمز عبور را بازیابی کنید')
      }
      const created = await tx.customer.create({ data })
      const withLogin = await this.createLogin(tx, created, input.password, role.id)
      return { customer: withLogin, userId: withLogin.userId as string }
    })
  }

  /** True when a user already uses this (normalized) mobile number as login. */
  async isMobileTaken(phone: string) {
    return Boolean(await this.findTakenLogin(this.prisma, phone))
  }

  async update(id: string, dto: CustomerDto, audit: AuditFn) {
    const existing = await this.findOrThrow(id)
    const { password: _ignored, ...fields } = dto
    const data = this.toData(fields)

    const customer = await this.prisma.$transaction(async (tx) => {
      // The login name is the mobile number, so it follows the customer's number.
      if (existing.userId && data.phone !== existing.phone) {
        const taken = await this.findTakenLogin(tx, data.phone, existing.userId)
        if (taken) throw ApiException.validation({ phone: 'کاربری با این شماره موبایل قبلاً ثبت شده است' })
        await tx.user.update({
          where: { id: existing.userId },
          data: { username: data.phone, email: loginEmail(data.phone), phone: data.phone },
        })
      }
      const updated = await tx.customer.update({ where: { id }, data })
      if (updated.userId) {
        await tx.user.update({ where: { id: updated.userId }, data: { fullName: updated.name, isActive: updated.isActive } })
      }
      return updated
    })
    audit({ summary: `ویرایش مشتری «${existing.name}»` })
    return toCustomerDto(customer)
  }

  /**
   * Creates the buyer's login (username = mobile number) or changes its password. The password is typed by management or
   * generated when empty, and can be sent to the customer's mobile by SMS.
   */
  async setAccount(id: string, dto: SetPasswordDto, actor: AuthUser, audit: AuditFn): Promise<PasswordChangeResult> {
    const customer = await this.findOrThrow(id)
    const phone = requireSmsPhone(dto, customer.phone)
    const { password, generated } = resolvePassword(dto)

    if (customer.userId) {
      const passwordHash = await bcrypt.hash(password, 12)
      await this.prisma.user.update({ where: { id: customer.userId }, data: { passwordHash, isActive: customer.isActive } })
    } else {
      const role = await this.customerRole()
      if (!role) throw this.missingRole()
      await this.prisma.$transaction(async (tx) => {
        if (await this.findTakenLogin(tx, customer.phone)) {
          throw new ApiException(409, 'کاربری با این شماره موبایل قبلاً ثبت شده است')
        }
        return this.createLogin(tx, customer, password, role.id)
      })
    }

    const sms = phone ? await sendPasswordSms(this.sms, actor, { username: customer.phone }, phone, password) : null
    audit({
      summary: `${customer.userId ? 'تغییر رمز عبور حساب کاربری' : 'ایجاد حساب کاربری'} مشتری «${customer.name}» ${
        generated ? 'با رمز تولیدشده' : 'با رمز دلخواه'
      }${sms ? (sms.smsStatus === 'SENT' ? ' و ارسال پیامک' : ' (ارسال پیامک ناموفق)') : ''}`,
      entityId: id,
    })
    return {
      generatedPassword: generated ? password : null,
      smsStatus: sms?.smsStatus ?? 'NONE',
      smsError: sms?.smsError ?? null,
    }
  }

  async remove(id: string, audit: AuditFn) {
    const customer = await this.findOrThrow(id)
    audit({ summary: `حذف مشتری «${customer.name}»` })
    await this.prisma.customer.delete({ where: { id } })
  }

  private customerRole() {
    return this.prisma.role.findUnique({ where: { name: 'customer' } })
  }

  private missingRole() {
    return new ApiException(500, 'نقش «خریدار» در سیستم تعریف نشده است (دستور db:seed را اجرا کنید)')
  }

  /** A user (other than `exceptUserId`) that already uses this mobile number as username or login e-mail. */
  private findTakenLogin(tx: Prisma.TransactionClient | PrismaService, phone: string, exceptUserId?: string) {
    return tx.user.findFirst({
      where: {
        OR: [{ username: phone }, { email: loginEmail(phone) }],
        ...(exceptUserId ? { id: { not: exceptUserId } } : {}),
      },
      select: { id: true },
    })
  }

  private async createLogin(tx: Prisma.TransactionClient, customer: Customer, password: string, roleId: string) {
    const user = await tx.user.create({
      data: {
        username: customer.phone,
        email: loginEmail(customer.phone),
        fullName: customer.name,
        phone: customer.phone,
        passwordHash: await bcrypt.hash(password, 12),
        isActive: customer.isActive,
        roles: { create: [{ roleId }] },
      },
    })
    return tx.customer.update({ where: { id: customer.id }, data: { userId: user.id } })
  }

  private toData(dto: Omit<CustomerDto, 'password'>) {
    const expectedLength = dto.type === 'REAL' ? 10 : 11
    if (dto.nationalId && dto.nationalId.length !== expectedLength) {
      throw ApiException.validation({
        nationalId: dto.type === 'REAL' ? 'کد ملی شخص حقیقی باید ۱۰ رقم باشد' : 'شناسه ملی شخص حقوقی باید ۱۱ رقم باشد',
      })
    }
    const phone = normalizePhone(dto.phone)
    if (!phone || !/^09\d{9}$/.test(phone)) {
      throw ApiException.validation({ phone: 'شماره موبایل معتبر نیست (مثل ۰۹۱۲۳۴۵۶۷۸۹)' })
    }
    return {
      type: dto.type,
      name: dto.name,
      nationalId: dto.nationalId ?? null,
      economicCode: dto.economicCode ?? null,
      postalCode: dto.postalCode ?? null,
      phone,
      address: dto.address ?? null,
      notes: dto.notes ?? null,
      isActive: dto.isActive,
    }
  }

  private async findOrThrow(id: string) {
    const customer = await this.prisma.customer.findUnique({ where: { id } })
    if (!customer) throw new ApiException(404, 'مشتری یافت نشد')
    return customer
  }
}
