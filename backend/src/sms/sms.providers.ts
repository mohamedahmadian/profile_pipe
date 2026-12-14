import { Logger } from '@nestjs/common'
import { SMS_STATUS, type SmsStatus } from './sms.constants'

/**
 * SMS gateway layer.
 *
 * Right now only the "log" provider exists: it does NOT contact any gateway, it just
 * records the message in the SmsLog table (status LOGGED). To add a real gateway:
 *   1. implement `SmsProvider` (see `LogSmsProvider`),
 *   2. register it in `createSmsProvider()` and `SMS_PROVIDERS`,
 *   3. return `{ status: 'SENT', messageId }` on success or `{ status: 'FAILED', error }` on failure.
 * Every caller keeps using `SmsService.send()` and nothing else has to change.
 */

export interface SmsProviderResult {
  status: SmsStatus
  messageId?: string
  error?: string
}

export interface SmsProviderConfig {
  sender: string | null
  username: string | null
  apiKey: string | null
}

export interface SmsProvider {
  name: string
  send(to: string, text: string, config: SmsProviderConfig): Promise<SmsProviderResult>
}

class LogSmsProvider implements SmsProvider {
  name = 'log'
  private readonly logger = new Logger('SMS:log')

  async send(to: string, text: string, config: SmsProviderConfig): Promise<SmsProviderResult> {
    this.logger.log(`from=${config.sender ?? '-'} to=${to} text=${JSON.stringify(text)}`)
    return { status: SMS_STATUS.LOGGED }
  }
}

export function createSmsProvider(name: string): SmsProvider {
  switch (name) {
    // case 'kavenegar': return new KavenegarProvider()
    default:
      return new LogSmsProvider()
  }
}
