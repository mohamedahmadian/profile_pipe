import type { Prisma } from '@prisma/client'

export const roleInclude = {
  permissions: { select: { permissionId: true } },
  _count: { select: { users: true } },
} satisfies Prisma.RoleInclude

export type RoleWithRelations = Prisma.RoleGetPayload<{ include: typeof roleInclude }>

export function toRoleDto(role: RoleWithRelations) {
  return {
    id: role.id,
    name: role.name,
    title: role.title,
    description: role.description,
    isSystem: role.isSystem,
    isSuperAdmin: role.isSuperAdmin,
    userCount: role._count.users,
    permissionIds: role.permissions.map((p) => p.permissionId),
    createdAt: role.createdAt,
    updatedAt: role.updatedAt,
  }
}
