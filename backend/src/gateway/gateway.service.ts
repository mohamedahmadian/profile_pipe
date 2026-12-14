import { Injectable } from '@nestjs/common'
import type { GatewayTransaction, GatewayTxStatus } from '@prisma/client'
import { randomInt } from 'node:crypto'
import { ApiException } from '../common/api-exception'
import { PrismaService } from '../prisma/prisma.service'
import { detectBank, hashCardNumber, isCardExpired, isValidCardNumber, maskCardNumber } from './card'
import { CardInputDto, PayDto } from './dto/gateway.dto'
import {
  CARD_MESSAGES,
  FEE_CAP,
  FEE_PERCENT,
  frontendOrigin,
  GATEWAY_MAX_AMOUNT,
  GATEWAY_MERCHANT_ID,
  GATEWAY_MIN_AMOUNT,
  MAX_ATTEMPTS,
  OTP_RESEND_MS,
  OTP_TTL_MS,
  REVERSAL_AFTER_MS,
  SESSION_TTL_MS,
  TEST_CARDS,
} from './gateway.constants'

export interface GatewayRequestInput {
  merchantId: string
  /** Rial. */
  amount: number
  description: string
  /** Where the payer returns to; the gateway appends `Authority` and `Status` (OK / NOK). */
  callbackUrl: string
  mobile?: string | null
  merchantRef?: string | null
}

/** Result codes follow Zarinpal: 100 success, 101 already verified, negative = error. */
export interface GatewayVerifyResult {
  code: number
  message: string
  refId?: string
  traceNo?: string
  cardPan?: string
  bankName?: string | null
  fee?: number
  feeType?: 'Merchant'
  paidAt?: Date
}

const PAID_STATUSES: GatewayTxStatus[] = ['PAID', 'VERIFIED']

const digits = (length: number) => Array.from({ length }, () => randomInt(10)).join('')
const fa = (n: number) => n.toLocaleString('fa-IR')

function maskMobile(mobile: string | null) {
  return mobile && mobile.length >= 8 ? `${mobile.slice(0, 4)}***${mobile.slice(-4)}` : null
}

/**
 * Built-in test gateway that behaves like a Shaparak gateway (Zarinpal flow):
 *  1. `request()` (merchant, server side)  -> authority + payment URL
 *  2. the payer opens the URL, asks for a dynamic password and pays with a card (`requestOtp`, `pay`) or cancels
 *  3. the gateway redirects to the merchant callback with `?Authority=...&Status=OK|NOK`
 *  4. `verify()` (merchant, server side) confirms the payment; unverified payments are reversed automatically.
 */
@Injectable()
export class GatewayService {
  constructor(private readonly prisma: PrismaService) {}

  // ------------------------------------------------------------ merchant API

  async request(input: GatewayRequestInput) {
    if (input.merchantId !== GATEWAY_MERCHANT_ID) throw new ApiException(403, 'پذیرنده درگاه معتبر نیست (کد ‎-۱۱)')
    if (!Number.isInteger(input.amount) || input.amount < GATEWAY_MIN_AMOUNT || input.amount > GATEWAY_MAX_AMOUNT) {
      throw ApiException.validation({
        amount: `مبلغ پرداخت آنلاین باید بین ${fa(GATEWAY_MIN_AMOUNT)} و ${fa(GATEWAY_MAX_AMOUNT)} ریال باشد`,
      })
    }

    const authority = `A${digits(35)}`
    await this.prisma.gatewayTransaction.create({
      data: {
        authority,
        merchantId: input.merchantId,
        amount: input.amount,
        description: input.description,
        callbackUrl: input.callbackUrl,
        mobile: input.mobile ?? null,
        merchantRef: input.merchantRef ?? null,
        expiresAt: new Date(Date.now() + SESSION_TTL_MS),
      },
    })
    return { code: 100, authority, paymentUrl: `${frontendOrigin()}/gateway/pay/${authority}` }
  }

  async verify(input: { merchantId: string; authority: string; amount: number }): Promise<GatewayVerifyResult> {
    const tx = await this.prisma.gatewayTransaction.findUnique({ where: { authority: input.authority } })
    if (!tx) return { code: -54, message: 'شناسه پرداخت (Authority) نامعتبر است' }
    if (tx.merchantId !== input.merchantId) return { code: -53, message: 'این پرداخت متعلق به این پذیرنده نیست' }
    if (tx.amount.toNumber() !== input.amount) return { code: -50, message: 'مبلغ پرداخت‌شده با مبلغ درخواست‌شده مطابقت ندارد' }

    if (tx.status === 'VERIFIED') return { code: 101, message: 'این پرداخت قبلاً تایید شده است', ...this.paidData(tx) }
    if (tx.status !== 'PAID' || !tx.paidAt) return { code: -51, message: 'پرداخت ناموفق بود' }

    if (Date.now() - tx.paidAt.getTime() > REVERSAL_AFTER_MS) {
      await this.prisma.gatewayTransaction.updateMany({
        where: { id: tx.id, status: 'PAID' },
        data: { status: 'REVERSED', failReason: 'پرداخت در مهلت مقرر تایید نشد و مبلغ به حساب پرداخت‌کننده بازگشت' },
      })
      return { code: -51, message: 'پرداخت در مهلت مقرر تایید نشد و مبلغ به حساب شما بازگشت' }
    }

    const fee = Math.min(Math.round((input.amount * FEE_PERCENT) / 100), FEE_CAP)
    const updated = await this.prisma.gatewayTransaction.updateMany({
      where: { id: tx.id, status: 'PAID' },
      data: { status: 'VERIFIED', verifiedAt: new Date(), fee },
    })
    const fresh = await this.prisma.gatewayTransaction.findUniqueOrThrow({ where: { id: tx.id } })
    if (updated.count === 0) {
      // Lost a race with a parallel verify call.
      return fresh.status === 'VERIFIED'
        ? { code: 101, message: 'این پرداخت قبلاً تایید شده است', ...this.paidData(fresh) }
        : { code: -51, message: 'پرداخت ناموفق بود' }
    }
    return { code: 100, message: 'پرداخت با موفقیت تایید شد', ...this.paidData(fresh) }
  }

  private paidData(tx: GatewayTransaction): Partial<GatewayVerifyResult> {
    return {
      refId: tx.refId ?? undefined,
      traceNo: tx.traceNo ?? undefined,
      cardPan: tx.cardPan ?? undefined,
      bankName: tx.bankName,
      fee: tx.fee?.toNumber() ?? 0,
      feeType: 'Merchant',
      paidAt: tx.paidAt ?? undefined,
    }
  }

  /** The merchant needs this to record failed / canceled attempts. */
  async findByAuthority(authority: string) {
    return this.prisma.gatewayTransaction.findUnique({ where: { authority } })
  }

  async markHandled(id: string) {
    const res = await this.prisma.gatewayTransaction.updateMany({ where: { id, handledAt: null }, data: { handledAt: new Date() } })
    return res.count > 0
  }

  // ------------------------------------------------------------ payer side (gateway page)

  async getSession(authority: string) {
    return this.toSession(await this.load(authority))
  }

  /** «درخواست رمز پویا»: validates the card, then "sends" a one-time password by SMS (shown on the page in test mode). */
  async requestOtp(authority: string, dto: CardInputDto) {
    const tx = await this.loadActive(authority)
    this.checkCard(dto)

    const now = Date.now()
    if (tx.otpSentAt && now - tx.otpSentAt.getTime() < OTP_RESEND_MS) {
      const wait = Math.ceil((OTP_RESEND_MS - (now - tx.otpSentAt.getTime())) / 1000)
      throw new ApiException(429, `برای دریافت مجدد رمز پویا ${fa(wait)} ثانیه صبر کنید`)
    }

    const otp = String(randomInt(100000, 1000000))
    const sentAt = new Date(now)
    await this.prisma.gatewayTransaction.update({
      where: { id: tx.id },
      data: { otp, otpSentAt: sentAt, otpExpiresAt: new Date(now + OTP_TTL_MS), cardHash: hashCardNumber(dto.pan) },
    })
    const mobile = maskMobile(tx.mobile)
    return {
      message: mobile ? `رمز پویا به شماره ${mobile} پیامک شد` : 'رمز پویا برای شما ارسال شد',
      bankName: detectBank(dto.pan),
      sentAt,
      expiresAt: new Date(now + OTP_TTL_MS),
      resendAt: new Date(now + OTP_RESEND_MS),
      /** Test mode only: a real gateway never returns the password. */
      testOtp: otp,
    }
  }

  async pay(authority: string, dto: PayDto) {
    const tx = await this.loadActive(authority)
    this.checkCard(dto)

    const now = new Date()
    if (!tx.otp || !tx.otpExpiresAt) throw ApiException.validation({ pin: CARD_MESSAGES.otpMissing })
    if (tx.otpExpiresAt < now) throw ApiException.validation({ pin: CARD_MESSAGES.otpExpired })
    if (tx.cardHash !== hashCardNumber(dto.pan)) throw ApiException.validation({ pin: CARD_MESSAGES.otpOtherCard })

    const masked = maskCardNumber(dto.pan)
    const bankName = detectBank(dto.pan)

    if (dto.pin !== tx.otp) {
      const attempts = tx.attempts + 1
      if (attempts >= MAX_ATTEMPTS) {
        return this.settle(tx.id, 'FAILED', {
          attempts,
          cardPan: masked,
          bankName,
          failReason: `تعداد دفعات مجاز ورود رمز اشتباه به پایان رسید (کد ۷۵)`,
        })
      }
      await this.prisma.gatewayTransaction.update({ where: { id: tx.id }, data: { attempts } })
      throw ApiException.validation({ pin: `رمز پویا اشتباه است (${fa(MAX_ATTEMPTS - attempts)} تلاش باقی‌مانده)` })
    }

    const scenario = TEST_CARDS.find((c) => c.pan === dto.pan)
    if (scenario && scenario.outcome !== 'SUCCESS') {
      return this.settle(tx.id, 'FAILED', {
        cardPan: masked,
        bankName,
        failReason: `${scenario.message} (کد ${fa(Number(scenario.code))})`,
      })
    }

    return this.settle(tx.id, 'PAID', {
      cardPan: masked,
      cardHash: hashCardNumber(dto.pan),
      bankName,
      refId: digits(12),
      traceNo: digits(6),
      paidAt: now,
      otp: null,
    })
  }

  async cancel(authority: string) {
    const tx = await this.load(authority)
    if (tx.status !== 'INIT') return this.toSession(tx)
    return this.settle(tx.id, 'CANCELED', { failReason: 'پرداخت توسط پرداخت‌کننده لغو شد' })
  }

  // ------------------------------------------------------------ internals

  /** Moves an open session to its final state exactly once (guards against double clicks). */
  private async settle(id: string, status: GatewayTxStatus, data: Partial<GatewayTransaction>) {
    const res = await this.prisma.gatewayTransaction.updateMany({ where: { id, status: 'INIT' }, data: { ...data, status } })
    if (res.count === 0) throw new ApiException(409, 'این پرداخت قبلاً نهایی شده است')
    return this.toSession(await this.prisma.gatewayTransaction.findUniqueOrThrow({ where: { id } }))
  }

  private async load(authority: string) {
    const tx = /^A\d{35}$/.test(authority)
      ? await this.prisma.gatewayTransaction.findUnique({ where: { authority } })
      : null
    if (!tx) throw new ApiException(404, 'پرداخت یافت نشد یا شناسه آن معتبر نیست')
    if (tx.status === 'INIT' && tx.expiresAt < new Date()) {
      return this.prisma.gatewayTransaction.update({
        where: { id: tx.id },
        data: { status: 'EXPIRED', failReason: 'زمان پرداخت به پایان رسید' },
      })
    }
    return tx
  }

  private async loadActive(authority: string) {
    const tx = await this.load(authority)
    if (tx.status !== 'INIT') throw new ApiException(409, 'این پرداخت دیگر قابل انجام نیست')
    return tx
  }

  private checkCard(card: CardInputDto) {
    if (!isValidCardNumber(card.pan)) throw ApiException.validation({ pan: CARD_MESSAGES.pan })
    if (isCardExpired(card.expMonth, card.expYear)) throw ApiException.validation({ expMonth: CARD_MESSAGES.expired })
  }

  private toSession(tx: GatewayTransaction) {
    const callbackStatus = PAID_STATUSES.includes(tx.status) ? 'OK' : 'NOK'
    const separator = tx.callbackUrl.includes('?') ? '&' : '?'
    return {
      authority: tx.authority,
      status: tx.status,
      amount: tx.amount.toNumber(),
      description: tx.description,
      merchantRef: tx.merchantRef,
      mobileMasked: maskMobile(tx.mobile),
      expiresAt: tx.expiresAt,
      serverTime: new Date(),
      otpResendAt: tx.otpSentAt ? new Date(tx.otpSentAt.getTime() + OTP_RESEND_MS) : null,
      otpExpiresAt: tx.otpExpiresAt,
      failReason: tx.failReason,
      refId: tx.refId,
      traceNo: tx.traceNo,
      cardPan: tx.cardPan,
      bankName: tx.bankName,
      /** Present once the session is over: where to send the payer back (the merchant callback). */
      redirectUrl:
        tx.status === 'INIT' ? null : `${tx.callbackUrl}${separator}Authority=${tx.authority}&Status=${callbackStatus}`,
      limits: { minAmount: GATEWAY_MIN_AMOUNT, maxAmount: GATEWAY_MAX_AMOUNT, maxAttempts: MAX_ATTEMPTS },
      testCards: TEST_CARDS.map((c) => ({ pan: c.pan, title: c.title, success: c.outcome === 'SUCCESS' })),
    }
  }
}
