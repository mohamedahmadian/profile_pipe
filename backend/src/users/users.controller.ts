import { Body, Controller, Delete, Get, Param, Post, Put, Query } from '@nestjs/common'
import { ok } from '../common/api-result'
import { AuditContext, CurrentUser, RequirePermissions } from '../common/decorators'
import type { RawQuery } from '../common/paging'
import { SetPasswordDto } from '../common/password-change'
import type { AuditFn, AuthUser } from '../common/types'
import { AssignRolesDto, CreateUserDto, UpdateUserDto } from './dto/user.dto'
import { UsersService } from './users.service'

@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get()
  @RequirePermissions('users.list')
  async list(@Query() query: RawQuery) {
    return ok(await this.users.list(query))
  }

  @Get(':id')
  @RequirePermissions('users.view')
  async get(@Param('id') id: string) {
    return ok(await this.users.get(id))
  }

  @Post()
  @RequirePermissions('users.create')
  async create(@Body() dto: CreateUserDto, @AuditContext() audit: AuditFn) {
    return ok(await this.users.create(dto, audit), 'کاربر با موفقیت ایجاد شد')
  }

  @Put(':id')
  @RequirePermissions('users.update')
  async update(
    @Param('id') id: string,
    @Body() dto: UpdateUserDto,
    @CurrentUser() current: AuthUser,
    @AuditContext() audit: AuditFn,
  ) {
    return ok(await this.users.update(id, dto, current, audit), 'اطلاعات کاربر با موفقیت ویرایش شد')
  }

  @Delete(':id')
  @RequirePermissions('users.delete')
  async remove(@Param('id') id: string, @CurrentUser() current: AuthUser, @AuditContext() audit: AuditFn) {
    await this.users.remove(id, current, audit)
    return ok(null, 'کاربر با موفقیت حذف شد')
  }

  /** Sets a new password (typed by management, or generated when `password` is empty), optionally sent by SMS. */
  @Post(':id/password')
  @RequirePermissions('users.password')
  async setPassword(
    @Param('id') id: string,
    @Body() dto: SetPasswordDto,
    @CurrentUser() current: AuthUser,
    @AuditContext() audit: AuditFn,
  ) {
    return ok(await this.users.setPassword(id, dto, current, audit), 'رمز عبور کاربر با موفقیت تغییر کرد')
  }

  @Put(':id/roles')
  @RequirePermissions('users.assignRoles')
  async assignRoles(
    @Param('id') id: string,
    @Body() dto: AssignRolesDto,
    @CurrentUser() current: AuthUser,
    @AuditContext() audit: AuditFn,
  ) {
    return ok(await this.users.assignRoles(id, dto, current, audit), 'نقش‌های کاربر با موفقیت به‌روزرسانی شد')
  }
}
