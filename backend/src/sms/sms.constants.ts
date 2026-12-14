export const SMS_STATUS = { LOGGED: 'LOGGED', SENT: 'SENT', FAILED: 'FAILED' } as const
export type SmsStatus = (typeof SMS_STATUS)[keyof typeof SMS_STATUS]

export const SMS_PROVIDERS = [{ value: 'log', label: 'فقط ثبت لاگ (بدون ارسال واقعی)' }] as const

export const MAX_RECIPIENTS = 200

export const DEFAULT_SMS_SETTINGS = { enabled: true, provider: 'log', senderNumber: '', username: '', apiKey: '' }

/** Keys of the `Setting` table used by the SMS system. */
export const SMS_SETTING_KEYS = {
  enabled: 'sms.enabled',
  provider: 'sms.provider',
  senderNumber: 'sms.senderNumber',
  username: 'sms.username',
  apiKey: 'sms.apiKey',
} as const
