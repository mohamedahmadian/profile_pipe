import { Controller, Get } from '@nestjs/common'
import { ok } from '../common/api-result'
import { RequirePermissions } from '../common/decorators'
import { PrismaService } from '../prisma/prisma.service'
import { toUserDto, userInclude } from '../users/user.mapper'

@Controller('dashboard')
export class DashboardController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('stats')
  @RequirePermissions('dashboard.view')
  async stats() {
    const [totalUsers, activeUsers, totalRoles, totalMenus, totalPermissions, recentUsers, roleDistribution] =
      await Promise.all([
        this.prisma.user.count(),
        this.prisma.user.count({ where: { isActive: true } }),
        this.prisma.role.count(),
        this.prisma.menu.count(),
        this.prisma.permission.count(),
        this.prisma.user.findMany({ take: 5, orderBy: { createdAt: 'desc' }, include: userInclude }),
        this.prisma.role.findMany({ select: { id: true, title: true, _count: { select: { users: true } } } }),
      ])

    return ok({
      totalUsers,
      activeUsers,
      inactiveUsers: totalUsers - activeUsers,
      totalRoles,
      totalMenus,
      totalPermissions,
      recentUsers: recentUsers.map(toUserDto),
      roleDistribution: roleDistribution.map((r) => ({ id: r.id, title: r.title, count: r._count.users })),
    })
  }
}
