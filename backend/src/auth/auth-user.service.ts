import { Injectable } from '@nestjs/common'
import { ApiException } from '../common/api-exception'
import type { AuthMenu, AuthUser } from '../common/types'
import { PrismaService } from '../prisma/prisma.service'
import { TokenService } from './token.service'

/**
 * Short-lived per-process cache of the resolved user (roles, menus, permissions), so a burst of API calls
 * does not repeat the same permission queries. It is cleared after every successful write request and
 * expires after a few seconds; with several server instances a permission change can take up to the TTL to apply.
 */
const AUTH_CACHE_TTL_MS = 10_000

@Injectable()
export class AuthUserService {
  private readonly cache = new Map<string, { user: AuthUser; expires: number }>()

  constructor(
    private readonly prisma: PrismaService,
    private readonly tokens: TokenService,
  ) {}

  clearCache() {
    this.cache.clear()
  }

  /** Resolves the authenticated user (with roles, allowed menus and endpoint permissions) from a Bearer header. */
  async authenticate(authorization: string | undefined): Promise<AuthUser> {
    const token = authorization?.startsWith('Bearer ') ? authorization.slice(7) : null
    if (!token) throw new ApiException(401, 'ابتدا وارد حساب کاربری شوید')

    const userId = await this.tokens.verify(token, 'access')
    if (!userId) throw new ApiException(401, 'نشست شما منقضی شده است')

    const cached = this.cache.get(userId)
    if (cached && cached.expires > Date.now()) return cached.user

    const user = await this.load(userId)
    this.cache.set(userId, { user, expires: Date.now() + AUTH_CACHE_TTL_MS })
    return user
  }

  async load(userId: string): Promise<AuthUser> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { roles: { include: { role: { select: { id: true, name: true, title: true, isSuperAdmin: true } } } } },
    })

    if (!user) throw new ApiException(401, 'کاربر یافت نشد')
    if (!user.isActive) throw new ApiException(403, 'حساب کاربری شما غیرفعال شده است')

    const roles = user.roles.map((ur) => ({ id: ur.role.id, name: ur.role.name, title: ur.role.title }))
    const isAdmin = user.roles.some((ur) => ur.role.isSuperAdmin)

    let permissions: string[]
    let menus: AuthMenu[]

    if (isAdmin) {
      // A super-admin role always has full access, including permissions and menus created later.
      const [allPermissions, allMenus] = await Promise.all([
        this.prisma.permission.findMany({ select: { key: true } }),
        this.prisma.menu.findMany({ where: { isActive: true } }),
      ])
      permissions = allPermissions.map((p) => p.key)
      // The buyer panel belongs to buyer accounts only.
      menus = allMenus.filter((m) => !m.path.startsWith('/portal'))
    } else {
      const rolePermissions = await this.prisma.rolePermission.findMany({
        where: { roleId: { in: roles.map((r) => r.id) } },
        select: { permission: { select: { key: true } } },
      })
      permissions = [...new Set(rolePermissions.map((rp) => rp.permission.key))]
      // A menu is visible when the user holds its permission (menus without a permission are open to everyone).
      menus = await this.prisma.menu.findMany({
        where: { isActive: true, OR: [{ permissionId: null }, { permission: { key: { in: permissions } } }] },
      })
    }

    menus.sort((a, b) => a.order - b.order)

    return {
      id: user.id,
      username: user.username,
      email: user.email,
      fullName: user.fullName,
      phone: user.phone,
      avatarFileId: user.avatarFileId,
      isActive: user.isActive,
      createdAt: user.createdAt,
      roles,
      isAdmin,
      permissions,
      menus: menus.map((m) => ({
        id: m.id,
        key: m.key,
        title: m.title,
        icon: m.icon,
        path: m.path,
        section: m.section,
        order: m.order,
      })),
    }
  }
}
