import { IsBoolean, IsIn } from 'class-validator'
import { MobileField, OptionalDigits, OptionalPasswordField, OptionalText, RequiredText } from '../../common/validation/decorators'

export const CUSTOMER_TYPES = ['REAL', 'LEGAL'] as const
export type CustomerTypeValue = (typeof CUSTOMER_TYPES)[number]

export class CustomerDto {
  @IsIn(CUSTOMER_TYPES, { message: 'نوع مشتری را انتخاب کنید' })
  type!: CustomerTypeValue

  @RequiredText('نام مشتری', { max: 150 })
  name!: string

  /** National code (10 digits, individual) or national ID (11 digits, company); checked against `type` in the service. */
  @OptionalDigits('کد ملی / شناسه ملی', { min: 10, max: 11 })
  nationalId?: string | null

  @OptionalDigits('کد اقتصادی', { min: 10, max: 14 })
  economicCode?: string | null

  @OptionalDigits('کد پستی', { min: 10, max: 10 })
  postalCode?: string | null

  @MobileField()
  phone!: string

  @OptionalText(300)
  address?: string | null

  @OptionalText(500)
  notes?: string | null

  @IsBoolean({ message: 'وضعیت معتبر نیست' })
  isActive: boolean = true

  /** Optional panel password, used only when creating (needs `customers.account`). Without it a random one is set. */
  @OptionalPasswordField()
  password?: string
}
