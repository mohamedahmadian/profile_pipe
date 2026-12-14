-- Menus and endpoints are now one concept (Permission): merge the two "assign to role" permissions/screens into one.
-- Existing grants are kept by renaming keys in place (role_permissions reference ids, so they follow).

-- roles.assignEndpoints  ->  roles.assignPermissions
UPDATE "Permission"
SET "key" = 'roles.assignPermissions',
    "path" = '/api/roles/:id/permissions',
    "title" = 'تعیین دسترسی‌های نقش'
WHERE "key" = 'roles.assignEndpoints';

-- endpoints.list  ->  permissions.list
UPDATE "Permission"
SET "key" = 'permissions.list',
    "path" = '/api/permissions',
    "title" = 'لیست دسترسی‌ها'
WHERE "key" = 'endpoints.list';

-- "role-endpoints" menu becomes the single "role-permissions" screen
UPDATE "Menu"
SET "key" = 'role-permissions',
    "path" = '/role-permissions',
    "title" = 'مجوزهای نقش‌ها'
WHERE "key" = 'role-endpoints';

-- Obsolete: separate menu assignment and the menu catalogue
DELETE FROM "Menu" WHERE "key" = 'role-menus';
DELETE FROM "Permission" WHERE "key" IN ('roles.assignMenus', 'menus.list');
