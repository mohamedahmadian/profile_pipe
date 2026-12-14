import { Body, Controller, Delete, Get, Param, Post, Put, Query } from '@nestjs/common'
import { ok } from '../common/api-result'
import { AuditAction, AuditContext, CurrentUser, RequirePermissions } from '../common/decorators'
import type { RawQuery } from '../common/paging'
import { SetPasswordDto } from '../common/password-change'
import type { AuditFn, AuthUser } from '../common/types'
import { CustomersService } from './customers.service'
import { CustomerDto } from './dto/customer.dto'

@Controller('customers')
export class CustomersController {
  constructor(private readonly customers: CustomersService) {}

  @Get()
  @RequirePermissions('customers.list')
  async list(@Query() query: RawQuery) {
    return ok(await this.customers.list(query))
  }

  @Post()
  @RequirePermissions('customers.create')
  async create(@Body() dto: CustomerDto, @CurrentUser() user: AuthUser, @AuditContext() audit: AuditFn) {
    return ok(await this.customers.create(dto, user, audit), 'مشتری با موفقیت ایجاد شد')
  }

  @Put(':id')
  @RequirePermissions('customers.update')
  async update(@Param('id') id: string, @Body() dto: CustomerDto, @AuditContext() audit: AuditFn) {
    return ok(await this.customers.update(id, dto, audit), 'مشتری با موفقیت ویرایش شد')
  }

  @Post(':id/account')
  @RequirePermissions('customers.account')
  @AuditAction('customers.account')
  async account(@Param('id') id: string, @Body() dto: SetPasswordDto, @CurrentUser() user: AuthUser, @AuditContext() audit: AuditFn) {
    return ok(await this.customers.setAccount(id, dto, user, audit), 'حساب کاربری مشتری ذخیره شد')
  }

  @Delete(':id')
  @RequirePermissions('customers.delete')
  async remove(@Param('id') id: string, @AuditContext() audit: AuditFn) {
    await this.customers.remove(id, audit)
    return ok(null, 'مشتری با موفقیت حذف شد')
  }
}
