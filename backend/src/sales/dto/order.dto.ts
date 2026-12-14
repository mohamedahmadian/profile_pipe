import { Type } from 'class-transformer'
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  Min,
  ValidateNested,
} from 'class-validator'
import { MobileField, OptionalDigits, OptionalText, RequiredText } from '../../common/validation/decorators'
import { GATEWAY_MAX_AMOUNT, GATEWAY_MIN_AMOUNT } from '../../gateway/gateway.constants'
import { ToLatinDigits } from '../../common/validation/transforms'

export class OrderItemInputDto {
  @IsString({ message: 'کالا را انتخاب کنید' })
  productId!: string

  @IsInt({ message: 'تعداد بسته باید عدد صحیح باشد' })
  @Min(1, { message: 'تعداد بسته باید حداقل ۱ باشد' })
  @Max(100000, { message: 'تعداد بسته نباید بیشتر از ۱۰۰٬۰۰۰ باشد' })
  bundleCount!: number
}

export class CreateOrderDto {
  @IsOptional()
  @IsString({ message: 'مشتری معتبر نیست' })
  customerId?: string

  @IsArray({ message: 'حداقل یک کالا انتخاب کنید' })
  @ArrayMinSize(1, { message: 'حداقل یک کالا انتخاب کنید' })
  @ArrayMaxSize(50, { message: 'حداکثر ۵۰ ردیف کالا مجاز است' })
  @ValidateNested({ each: true })
  @Type(() => OrderItemInputDto)
  items!: OrderItemInputDto[]

  @OptionalText(500)
  buyerNote?: string | null
}

export class UpdateItemWeightDto {
  @IsString({ message: 'ردیف سفارش معتبر نیست' })
  itemId!: string

  @IsNumber({ maxDecimalPlaces: 3 }, { message: 'وزن معتبر نیست' })
  @Min(0.001, { message: 'وزن باید بیشتر از صفر باشد' })
  @Max(1_000_000, { message: 'وزن بیش از حد مجاز است' })
  approxWeightKg!: number
}

export class UpdateOrderItemsDto {
  @IsArray()
  @ArrayMinSize(1, { message: 'حداقل یک ردیف لازم است' })
  @ValidateNested({ each: true })
  @Type(() => UpdateItemWeightDto)
  items!: UpdateItemWeightDto[]
}

export class OrderNotesDto {
  @OptionalText(1000)
  financeNote?: string | null

  @OptionalText(500)
  loadingFeeNote?: string | null
}

export class CancelOrderDto {
  @OptionalText(300)
  reason?: string | null
}

export class ReleaseExitDto {
  @RequiredText('علت صدور مجوز خروج', { max: 300 })
  reason!: string
}

export class RemittanceDto {
  @ToLatinDigits()
  @Matches(/^[0-9]{3,20}$/, { message: 'شماره حواله باید ۳ تا ۲۰ رقم باشد' })
  number!: string
}

export const PAYMENT_METHODS = ['RECEIPT', 'GATEWAY', 'CREDIT', 'CASH_CHEQUE'] as const

export class CreatePaymentDto {
  @IsIn(PAYMENT_METHODS, { message: 'روش پرداخت را انتخاب کنید' })
  method!: (typeof PAYMENT_METHODS)[number]

  @IsNumber({ maxDecimalPlaces: 0 }, { message: 'مبلغ معتبر نیست' })
  @Min(1000, { message: 'مبلغ باید حداقل ۱٬۰۰۰ ریال باشد' })
  @Max(1_000_000_000_000, { message: 'مبلغ بیش از حد مجاز است' })
  amount!: number

  @OptionalText(60)
  referenceNo?: string | null

  @OptionalText(100)
  receiptFileId?: string | null

  @OptionalText(40)
  paidAt?: string | null

  @OptionalText(300)
  description?: string | null

  /** Staff only: record an already verified payment (cash / cheque / checked receipt) as approved. */
  @IsOptional()
  @IsBoolean()
  approve?: boolean
}

/** Opens an online (gateway) payment of this amount (Rial) for an order. */
export class GatewayPaymentDto {
  @IsNumber({ maxDecimalPlaces: 0 }, { message: 'مبلغ معتبر نیست' })
  @Min(GATEWAY_MIN_AMOUNT, { message: `مبلغ پرداخت آنلاین باید حداقل ${GATEWAY_MIN_AMOUNT.toLocaleString('fa-IR')} ریال باشد` })
  @Max(GATEWAY_MAX_AMOUNT, {
    message: `سقف هر تراکنش آنلاین ${GATEWAY_MAX_AMOUNT.toLocaleString('fa-IR')} ریال است؛ پرداخت را در چند نوبت انجام دهید`,
  })
  amount!: number
}

/** The query the gateway appends to the callback URL: `?Authority=...&Status=OK|NOK`. */
export class GatewayCallbackDto {
  @IsString({ message: 'شناسه پرداخت معتبر نیست' })
  @Matches(/^A\d{35}$/, { message: 'شناسه پرداخت معتبر نیست' })
  authority!: string

  @IsOptional()
  @IsIn(['OK', 'NOK'], { message: 'وضعیت پرداخت معتبر نیست' })
  status?: 'OK' | 'NOK'
}

export class ReviewDto {
  @OptionalText(300)
  note?: string | null
}

export class DriverInputDto {
  @RequiredText('نام راننده', { max: 100 })
  name!: string

  @OptionalDigits('کد ملی راننده', { min: 10, max: 10 })
  nationalId?: string | null

  @MobileField()
  phone!: string

  @RequiredText('شماره پلاک', { max: 30 })
  plate!: string

  @OptionalText(60)
  vehicleType?: string | null
}

export class AddOrderDriverDto {
  /** Pick one of the buyer's saved drivers... */
  @IsOptional()
  @IsString({ message: 'راننده معتبر نیست' })
  driverId?: string

  /** ...or send a new driver (saved to the buyer's list automatically). */
  @IsOptional()
  @ValidateNested()
  @Type(() => DriverInputDto)
  driver?: DriverInputDto
}

export class RecordWeighingDto {
  @IsString({ message: 'کالا را انتخاب کنید' })
  orderItemId!: string

  @IsNumber({ maxDecimalPlaces: 3 }, { message: 'وزن معتبر نیست' })
  @Min(0.001, { message: 'وزن باید بیشتر از صفر باشد' })
  @Max(1_000_000, { message: 'وزن بیش از حد مجاز است' })
  weightKg!: number

  @OptionalText(100)
  ticketFileId?: string | null

  @OptionalText(300)
  note?: string | null
}
