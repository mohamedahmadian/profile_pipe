import type { Prisma } from '@prisma/client'
import { fileUrl } from '../common/constants'

export const userInclude = {
  roles: { include: { role: { select: { id: true, name: true, title: true, isSuperAdmin: true } } } },
} satisfies Prisma.UserInclude

export type UserWithRoles = Prisma.UserGetPayload<{ include: typeof userInclude }>

export function toUserDto(user: UserWithRoles) {
  return {
    id: user.id,
    username: user.username,
    email: user.email,
    fullName: user.fullName,
    phone: user.phone,
    isActive: user.isActive,
    avatarUrl: fileUrl(user.avatarFileId),
    roles: user.roles.map(({ role }) => ({ id: role.id, name: role.name, title: role.title })),
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  }
}
