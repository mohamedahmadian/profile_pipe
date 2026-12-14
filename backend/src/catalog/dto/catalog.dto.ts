import { ArrayMaxSize, IsArray, IsBoolean, IsInt, IsOptional, IsString, Max, Min } from 'class-validator'
import { OptionalNumber, OptionalText, RequiredText } from '../../common/validation/decorators'

export const PRODUCT_MAX_IMAGES = 10

export class ProductGroupDto {
  @RequiredText('نام گروه کالا', { max: 80 })
  name!: string

  /** Picture of the group: the id of an uploaded file. */
  @OptionalText(40)
  imageFileId?: string | null

  @IsBoolean({ message: 'وضعیت معتبر نیست' })
  isActive: boolean = true
}

export class ProductDto {
  @RequiredText('نام کالا', { max: 150 })
  name!: string

  @RequiredText('گروه کالا')
  groupId!: string

  @OptionalText(40)
  code?: string | null

  @OptionalText(40)
  dimensions?: string | null

  @OptionalNumber('ضخامت', { max: 1000, decimals: 2 })
  thicknessMm?: number | null

  @OptionalNumber('طول شاخه', { max: 1000, decimals: 2 })
  lengthM?: number | null

  @OptionalNumber('وزن شاخه', { max: 100000, decimals: 3 })
  pieceWeightKg?: number | null

  @OptionalNumber('تعداد شاخه در بسته', { max: 100000, int: true })
  piecesPerBundle?: number | null

  @OptionalNumber('وزن تقریبی هر بسته', { max: 100000, decimals: 3 })
  bundleWeightKg?: number | null

  /** Main picture ("logo"): the id of an uploaded file. */
  @OptionalText(40)
  logoFileId?: string | null

  /** Extra pictures (ids of uploaded files), in display order. */
  @IsOptional()
  @IsArray({ message: 'تصاویر کالا معتبر نیست' })
  @ArrayMaxSize(PRODUCT_MAX_IMAGES, { message: `حداکثر ${PRODUCT_MAX_IMAGES.toLocaleString('fa-IR')} تصویر اضافه مجاز است` })
  @IsString({ each: true, message: 'تصاویر کالا معتبر نیست' })
  imageFileIds?: string[]

  @IsBoolean({ message: 'وضعیت معتبر نیست' })
  isActive: boolean = true
}

const MAX_PRICE = 2_000_000_000

export class GroupPriceDto {
  @RequiredText('گروه کالا')
  groupId!: string

  @IsInt({ message: 'قیمت باید عدد صحیح باشد' })
  @Min(1, { message: 'قیمت باید بیشتر از صفر باشد' })
  @Max(MAX_PRICE, { message: 'قیمت واردشده بیش از حد مجاز است' })
  pricePerKg!: number
}

export class ProductPriceDto {
  @RequiredText('کالا')
  productId!: string

  /** `null` removes the product-specific price (the group price applies again). */
  @IsOptional()
  @IsInt({ message: 'قیمت باید عدد صحیح باشد' })
  @Min(1, { message: 'قیمت باید بیشتر از صفر باشد' })
  @Max(MAX_PRICE, { message: 'قیمت واردشده بیش از حد مجاز است' })
  pricePerKg?: number | null
}
