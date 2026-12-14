import { Injectable } from '@nestjs/common'
import type { Prisma } from '@prisma/client'
import type { AuditFn } from '../common/types'
import { PrismaService } from '../prisma/prisma.service'
import { SalesSettingsDto } from './dto/sales-settings.dto'
import { DEFAULT_SALES_SETTINGS, SALES_KEYS as K, SMS_EVENTS, smsTemplateKey, type SmsEvent } from './sales.constants'

type Db = PrismaService | Prisma.TransactionClient

@Injectable()
export class SalesSettingsService {
  constructor(private readonly prisma: PrismaService) {}

  private async load() {
    const rows = await this.prisma.setting.findMany({ where: { key: { startsWith: 'sales.' } } })
    return new Map(rows.map((r) => [r.key, r.value]))
  }

  /** Values printed on invoices and shown to the buyer (no secrets here). */
  async getInfo() {
    const map = await this.load()
    const get = (key: string) => map.get(key) ?? ''
    const vat = Number(map.get(K.vatPercent))
    return {
      vatPercent: Number.isFinite(vat) ? vat : DEFAULT_SALES_SETTINGS.vatPercent,
      priceExpiryTime: map.get(K.priceExpiryTime) || DEFAULT_SALES_SETTINGS.priceExpiryTime,
      seller: {
        name: get(K.sellerName),
        nationalId: get(K.sellerNationalId),
        economicCode: get(K.sellerEconomicCode),
        postalCode: get(K.sellerPostalCode),
        phone: get(K.sellerPhone),
        address: get(K.sellerAddress),
      },
      bank: { name: get(K.bankName), owner: get(K.bankOwner), account: get(K.bankAccount), sheba: get(K.bankSheba) },
      proformaNote: get(K.proformaNote),
    }
  }

  async get() {
    const map = await this.load()
    return {
      ...(await this.getInfo()),
      smsTemplates: SMS_EVENTS.map((e) => ({
        key: e.key,
        title: e.title,
        template: map.get(smsTemplateKey(e.key)) ?? e.template,
        defaultTemplate: e.template,
      })),
    }
  }

  async save(dto: SalesSettingsDto, audit: AuditFn) {
    const entries: Record<string, string> = {
      [K.vatPercent]: String(dto.vatPercent),
      [K.priceExpiryTime]: dto.priceExpiryTime,
      [K.sellerName]: dto.seller.name ?? '',
      [K.sellerNationalId]: dto.seller.nationalId ?? '',
      [K.sellerEconomicCode]: dto.seller.economicCode ?? '',
      [K.sellerPostalCode]: dto.seller.postalCode ?? '',
      [K.sellerPhone]: dto.seller.phone ?? '',
      [K.sellerAddress]: dto.seller.address ?? '',
      [K.bankName]: dto.bank.name ?? '',
      [K.bankOwner]: dto.bank.owner ?? '',
      [K.bankAccount]: dto.bank.account ?? '',
      [K.bankSheba]: dto.bank.sheba ?? '',
      [K.proformaNote]: dto.proformaNote ?? '',
    }
    const known = new Set<string>(SMS_EVENTS.map((e) => e.key))
    for (const [event, template] of Object.entries(dto.smsTemplates ?? {})) {
      if (known.has(event)) entries[smsTemplateKey(event as SmsEvent)] = String(template).slice(0, 500)
    }
    await this.prisma.$transaction(
      Object.entries(entries).map(([key, value]) =>
        this.prisma.setting.upsert({ where: { key }, update: { value }, create: { key, value } }),
      ),
    )
    audit({ summary: 'ویرایش تنظیمات فروش' })
    return this.get()
  }

  async smsTemplate(event: SmsEvent) {
    const row = await this.prisma.setting.findUnique({ where: { key: smsTemplateKey(event) } })
    if (row) return row.value
    return SMS_EVENTS.find((e) => e.key === event)?.template ?? ''
  }

  /** Atomically takes the next remittance number. */
  async nextRemittanceNumber(db: Db) {
    await db.setting.upsert({
      where: { key: K.remittanceCounter },
      update: {},
      create: { key: K.remittanceCounter, value: String(DEFAULT_SALES_SETTINGS.remittanceStart) },
    })
    const rows = await (db as Prisma.TransactionClient).$queryRaw<{ value: string }[]>`
      UPDATE "Setting" SET "value" = ("value"::bigint + 1)::text WHERE "key" = ${K.remittanceCounter} RETURNING "value"`
    return rows[0].value
  }
}
