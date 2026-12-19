/** True when `pathname` belongs to this menu item, preferring a more specific sibling path. */
export function isMenuActive(path: string, pathname: string, menus: { path: string }[]) {
  if (pathname === path) return true
  if (!pathname.startsWith(`${path}/`)) return false
  return !menus.some((m) => m.path !== path && (pathname === m.path || pathname.startsWith(`${m.path}/`)))
}

/** Longest matching menu for breadcrumbs and similar lookups. */
export function findMenuForPath<T extends { path: string }>(menus: T[], pathname: string): T | undefined {
  return [...menus]
    .sort((a, b) => b.path.length - a.path.length)
    .find((m) => pathname === m.path || pathname.startsWith(`${m.path}/`))
}
