import { Injectable, Logger } from '@nestjs/common'
import { PrismaService } from '../prisma/prisma.service'
import { SmsService } from '../sms/sms.service'
import { SalesSettingsService } from './sales-settings.service'
import type { SmsEvent } from './sales.constants'

export type NotifyVars = Record<string, string | number | null | undefined>

const fa = (value: string | number) => (typeof value === 'number' ? value.toLocaleString('fa-IR') : value)

/** Sends the buyer an SMS when something happens to an order. Never throws: a failed SMS must not break the workflow. */
@Injectable()
export class OrderNotifierService {
  private readonly logger = new Logger(OrderNotifierService.name)

  constructor(
    private readonly prisma: PrismaService,
    private readonly sms: SmsService,
    private readonly settings: SalesSettingsService,
  ) {}

  async notify(orderId: string, event: SmsEvent, vars: NotifyVars = {}) {
    try {
      const order = await this.prisma.order.findUnique({
        where: { id: orderId },
        include: { customer: { select: { name: true, phone: true } } },
      })
      if (!order) return
      const template = (await this.settings.smsTemplate(event)).trim()
      if (!template) return // an empty template switches this notification off

      const values: NotifyVars = { customer: order.customer.name, order: order.number, ...vars }
      const message = template.replace(/\{(\w+)\}/g, (_m, key: string) => {
        const value = values[key]
        return value === null || value === undefined ? '' : String(typeof value === 'number' ? fa(value) : value)
      })
      await this.sms.send({ to: order.customer.phone, message, source: 'orders' })
    } catch (error) {
      this.logger.warn(`SMS notification "${event}" failed: ${error instanceof Error ? error.message : String(error)}`)
    }
  }
}
