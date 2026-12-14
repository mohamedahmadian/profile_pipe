import { Body, Controller, Get, Param, Post } from '@nestjs/common'
import { ok } from '../common/api-result'
import { Public } from '../common/decorators'
import { CardInputDto, PayDto } from './dto/gateway.dto'
import { GatewayService } from './gateway.service'

/**
 * The payer-facing side of the test gateway (the page the shop redirects to). The authority is the only credential,
 * exactly like a real gateway URL, so every route is public. The merchant side (`request` / `verify`) is not exposed
 * over HTTP; the shop calls `GatewayService` directly.
 */
@Controller('gateway/sessions')
export class GatewayController {
  constructor(private readonly gateway: GatewayService) {}

  @Public()
  @Get(':authority')
  async session(@Param('authority') authority: string) {
    return ok(await this.gateway.getSession(authority))
  }

  @Public()
  @Post(':authority/otp')
  async otp(@Param('authority') authority: string, @Body() dto: CardInputDto) {
    const result = await this.gateway.requestOtp(authority, dto)
    return ok(result, result.message)
  }

  @Public()
  @Post(':authority/pay')
  async pay(@Param('authority') authority: string, @Body() dto: PayDto) {
    return ok(await this.gateway.pay(authority, dto))
  }

  @Public()
  @Post(':authority/cancel')
  async cancel(@Param('authority') authority: string) {
    return ok(await this.gateway.cancel(authority))
  }
}
