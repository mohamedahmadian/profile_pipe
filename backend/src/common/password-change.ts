import { randomInt } from 'node:crypto'
import { IsBoolean, IsOptional } from 'class-validator'
import { ApiException } from './api-exception'
import { OptionalPasswordField } from './validation/decorators'
import { normalizePhone } from '../sms/phone'
import { SMS_STATUS } from '../sms/sms.constants'
import type { SmsService } from '../sms/sms.service'

/** Body of "management sets a new password": leave `password` empty to let the system generate one. */
export class SetPasswordDto {
  @OptionalPasswordField()
  password?: string

  @IsOptional()
  @IsBoolean({ message: 'گزینه ارسال پیامک معتبر نیست' })
  sendSms?: boolean
}

export interface PasswordChangeResult {
  /** The system-generated password (shown once to the admin); null when the admin typed it. */
  generatedPassword: string | null
  smsStatus: 'NONE' | 'SENT' | 'FAILED'
  smsError: string | null
}

// No look-alike characters (0/O, 1/l/I) so the password can be read out over the phone.
const ALPHABET = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789'

export function generatePassword(length = 8) {
  return Array.from({ length }, () => ALPHABET[randomInt(ALPHABET.length)]).join('')
}

/** The password to store: the typed one, or a generated one. */
export function resolvePassword(dto: SetPasswordDto) {
  return dto.password ? { password: dto.password, generated: false } : { password: generatePassword(), generated: true }
}

/** Validates (before anything is changed) that an SMS can be sent to this account and returns the mobile number. */
export function requireSmsPhone(dto: SetPasswordDto, phone: string | null | undefined) {
  if (!dto.sendSms) return null
  const normalized = phone ? normalizePhone(phone) : null
  if (!normalized) throw ApiException.validation({ sendSms: 'برای این کاربر شماره موبایل معتبر ثبت نشده است؛ ارسال پیامک ممکن نیست' })
  return normalized
}

/** Sends the new password by SMS (the report only stores a masked copy). Never throws. */
export async function sendPasswordSms(
  sms: SmsService,
  actor: { id: string; username: string },
  account: { username: string },
  phone: string,
  password: string,
): Promise<Pick<PasswordChangeResult, 'smsStatus' | 'smsError'>> {
  const text = (shown: string) => `رمز عبور جدید شما\nنام کاربری: ${account.username}\nرمز عبور: ${shown}`
  const log = await sms.send({
    to: phone,
    message: text(password),
    logMessage: text('******'),
    source: 'password-change',
    user: { id: actor.id, username: actor.username },
  })
  return log.status === SMS_STATUS.FAILED
    ? { smsStatus: 'FAILED', smsError: log.errorMessage ?? 'ارسال پیامک ناموفق بود' }
    : { smsStatus: 'SENT', smsError: null }
}
