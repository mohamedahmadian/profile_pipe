import { fileUrl } from '../common/constants'
import type { AuthUser } from '../common/types'

/** Public shape of the authenticated user (used by /auth/me, login and profile). */
export function toMeDto(user: AuthUser) {
  return {
    id: user.id,
    username: user.username,
    email: user.email,
    fullName: user.fullName,
    phone: user.phone,
    avatarUrl: fileUrl(user.avatarFileId),
    createdAt: user.createdAt,
    roles: user.roles,
    isAdmin: user.isAdmin,
    permissions: user.permissions,
    menus: user.menus,
  }
}
