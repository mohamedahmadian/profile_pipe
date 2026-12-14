import { Injectable, Logger, type OnApplicationBootstrap } from '@nestjs/common'
import { METHOD_METADATA } from '@nestjs/common/constants'
import { DiscoveryService, MetadataScanner, Reflector } from '@nestjs/core'
import {
  AUTHENTICATED_KEY,
  IS_PUBLIC_KEY,
  PERMISSIONS_KEY,
  type PermissionRequirement,
} from '../common/decorators'
import { PrismaService } from '../prisma/prisma.service'

/**
 * Startup safety net for the deny-by-default policy:
 *  - throws when a route has no access declaration (it would answer 403 to everybody);
 *  - logs an error for permission keys used in code that do not exist in the database yet (run the seed).
 */
@Injectable()
export class AccessPolicyCheck implements OnApplicationBootstrap {
  private readonly logger = new Logger(AccessPolicyCheck.name)

  constructor(
    private readonly discovery: DiscoveryService,
    private readonly scanner: MetadataScanner,
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async onApplicationBootstrap() {
    const undeclared: string[] = []
    const usedKeys = new Set<string>()

    for (const wrapper of this.discovery.getControllers()) {
      const type = wrapper.metatype as (new (...args: never[]) => object) | null
      if (!type) continue
      const prototype = type.prototype as Record<string, unknown>

      for (const name of this.scanner.getAllMethodNames(prototype)) {
        const handler = prototype[name] as (...args: never[]) => unknown
        if (this.reflector.get(METHOD_METADATA, handler) === undefined) continue // not a route

        const targets = [handler, type]
        const requirement = this.reflector.getAllAndOverride<PermissionRequirement | undefined>(PERMISSIONS_KEY, targets)
        requirement?.keys.forEach((key) => usedKeys.add(key))

        const declared =
          requirement ||
          this.reflector.getAllAndOverride<boolean | undefined>(IS_PUBLIC_KEY, targets) ||
          this.reflector.getAllAndOverride<boolean | undefined>(AUTHENTICATED_KEY, targets)
        if (!declared) undeclared.push(`${type.name}.${name}`)
      }
    }

    if (undeclared.length > 0) {
      throw new Error(
        `Routes without an access declaration (add @RequirePermissions, @RequireAnyPermission, @Authenticated or @Public):\n  - ${undeclared.join('\n  - ')}`,
      )
    }

    const existing = new Set((await this.prisma.permission.findMany({ select: { key: true } })).map((p) => p.key))
    const missing = [...usedKeys].filter((key) => !existing.has(key))
    if (missing.length > 0) {
      this.logger.error(`Permissions used in code but missing in the database (run "npm run db:seed"): ${missing.join(', ')}`)
    }
  }
}
