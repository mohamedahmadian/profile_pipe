import type { Customer } from '@prisma/client'

export function toCustomerDto(c: Customer) {
  return {
    id: c.id,
    type: c.type,
    name: c.name,
    nationalId: c.nationalId,
    economicCode: c.economicCode,
    postalCode: c.postalCode,
    phone: c.phone,
    address: c.address,
    notes: c.notes,
    isActive: c.isActive,
    hasAccount: c.userId !== null,
    createdAt: c.createdAt,
    updatedAt: c.updatedAt,
  }
}
