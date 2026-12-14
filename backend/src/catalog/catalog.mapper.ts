import type { Prisma } from '@prisma/client'
import { fileUrl } from '../common/constants'

export const productGroupInclude = { _count: { select: { products: true } } } satisfies Prisma.ProductGroupInclude
export const productInclude = { group: { select: { id: true, name: true, imageFileId: true } } } satisfies Prisma.ProductInclude

export type PriceSource = 'PRODUCT' | 'GROUP'

export interface EffectivePrice {
  pricePerKg: number
  source: PriceSource
  effectiveAt: Date
}

const num = (value: Prisma.Decimal | null) => (value === null ? null : value.toNumber())

export function toProductGroupDto(g: Prisma.ProductGroupGetPayload<{ include: typeof productGroupInclude }>) {
  return {
    id: g.id,
    name: g.name,
    imageFileId: g.imageFileId,
    imageUrl: fileUrl(g.imageFileId),
    isActive: g.isActive,
    productCount: g._count.products,
    createdAt: g.createdAt,
    updatedAt: g.updatedAt,
  }
}

export function toProductDto(p: Prisma.ProductGetPayload<{ include: typeof productInclude }>, price: EffectivePrice | null) {
  return {
    id: p.id,
    name: p.name,
    code: p.code,
    groupId: p.group.id,
    groupName: p.group.name,
    groupImageUrl: fileUrl(p.group.imageFileId),
    dimensions: p.dimensions,
    thicknessMm: num(p.thicknessMm),
    lengthM: num(p.lengthM),
    pieceWeightKg: num(p.pieceWeightKg),
    piecesPerBundle: p.piecesPerBundle,
    bundleWeightKg: num(p.bundleWeightKg),
    logoFileId: p.logoFileId,
    logoUrl: fileUrl(p.logoFileId),
    images: p.imageFileIds.map((id) => ({ id, url: fileUrl(id) ?? '' })),
    isActive: p.isActive,
    pricePerKg: price?.pricePerKg ?? null,
    priceSource: price?.source ?? null,
    priceEffectiveAt: price?.effectiveAt ?? null,
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
  }
}
