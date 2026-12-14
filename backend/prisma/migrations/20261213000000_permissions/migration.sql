-- Unifies menus and endpoints into a single Permission model (Role -> Permission), keeping existing data.

-- 1) Super-admin flag replaces the hard-coded "admin" role name
ALTER TABLE "Role" ADD COLUMN "isSuperAdmin" BOOLEAN NOT NULL DEFAULT false;
UPDATE "Role" SET "isSuperAdmin" = true WHERE "name" = 'admin';

-- 2) Endpoint -> Permission
ALTER TABLE "Endpoint" RENAME TO "Permission";
ALTER TABLE "Permission" RENAME CONSTRAINT "Endpoint_pkey" TO "Permission_pkey";
ALTER INDEX "Endpoint_key_key" RENAME TO "Permission_key_key";
ALTER TABLE "Permission" ALTER COLUMN "method" DROP NOT NULL;
ALTER TABLE "Permission" ALTER COLUMN "path" DROP NOT NULL;

-- 3) RoleEndpoint -> RolePermission
ALTER TABLE "RoleEndpoint" RENAME TO "RolePermission";
ALTER TABLE "RolePermission" RENAME COLUMN "endpointId" TO "permissionId";
ALTER TABLE "RolePermission" RENAME CONSTRAINT "RoleEndpoint_pkey" TO "RolePermission_pkey";
ALTER TABLE "RolePermission" RENAME CONSTRAINT "RoleEndpoint_roleId_fkey" TO "RolePermission_roleId_fkey";
ALTER TABLE "RolePermission" RENAME CONSTRAINT "RoleEndpoint_endpointId_fkey" TO "RolePermission_permissionId_fkey";
ALTER INDEX "RoleEndpoint_endpointId_idx" RENAME TO "RolePermission_permissionId_idx";

-- 4) Menu gets a permission
ALTER TABLE "Menu" ADD COLUMN "permissionId" TEXT;

UPDATE "Menu" m
SET "permissionId" = p."id"
FROM (VALUES
  ('dashboard',      'dashboard.view'),
  ('users',          'users.list'),
  ('roles',          'roles.list'),
  ('user-roles',     'users.assignRoles'),
  ('role-menus',     'roles.assignMenus'),
  ('role-endpoints', 'roles.assignEndpoints'),
  ('countries',      'countries.list'),
  ('provinces',      'provinces.list'),
  ('cities',         'cities.list'),
  ('sms-settings',   'sms.settings.view'),
  ('sms-send',       'sms.send'),
  ('sms-logs',       'sms.logs.list'),
  ('settings',       'settings.update'),
  ('audit-logs',     'audit.list')
) AS map(menu_key, permission_key)
JOIN "Permission" p ON p."key" = map.permission_key
WHERE m."key" = map.menu_key;

-- 5) Keep what roles could already see: a role that had a menu now holds that menu's permission
INSERT INTO "RolePermission" ("roleId", "permissionId")
SELECT DISTINCT rm."roleId", m."permissionId"
FROM "RoleMenu" rm
JOIN "Menu" m ON m."id" = rm."menuId"
WHERE m."permissionId" IS NOT NULL
ON CONFLICT DO NOTHING;

-- 6) Drop the old role <-> menu link
DROP TABLE "RoleMenu";

-- CreateIndex
CREATE INDEX "Menu_permissionId_idx" ON "Menu"("permissionId");

-- AddForeignKey
ALTER TABLE "Menu" ADD CONSTRAINT "Menu_permissionId_fkey" FOREIGN KEY ("permissionId") REFERENCES "Permission"("id") ON DELETE SET NULL ON UPDATE CASCADE;
