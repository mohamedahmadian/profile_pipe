import type { MenuItem } from '@/types'

const PREFIX = 'portal-cart:'
export const PORTAL_CART_EVENT = 'portal-cart-changed'

export const PORTAL_CART_MENU: MenuItem = {
  id: 'portal-cart',
  key: 'portal-cart',
  title: 'سبد خرید',
  icon: 'ShoppingCart',
  path: '/portal/cart',
  section: 'سفارش',
  order: 91.5,
}

export interface PortalCart {
  quantities: Record<string, number>
  note: string
}

const emptyCart = (): PortalCart => ({ quantities: {}, note: '' })

function storageKey(userId: string) {
  return `${PREFIX}${userId}`
}

function notify() {
  window.dispatchEvent(new Event(PORTAL_CART_EVENT))
}

function parseCart(raw: string | null): PortalCart {
  if (!raw) return emptyCart()
  try {
    const parsed = JSON.parse(raw) as Partial<PortalCart>
    const quantities: Record<string, number> = {}
    if (parsed.quantities && typeof parsed.quantities === 'object') {
      for (const [id, value] of Object.entries(parsed.quantities)) {
        const qty = Math.floor(Number(value))
        if (id && qty > 0) quantities[id] = qty
      }
    }
    return { quantities, note: typeof parsed.note === 'string' ? parsed.note : '' }
  } catch {
    return emptyCart()
  }
}

export function cartItemCount(cart: PortalCart) {
  return Object.values(cart.quantities).filter((qty) => qty > 0).length
}

export function loadPortalCart(userId: string): PortalCart {
  try {
    return parseCart(localStorage.getItem(storageKey(userId)))
  } catch {
    return emptyCart()
  }
}

export function savePortalCart(userId: string, cart: PortalCart) {
  const quantities: Record<string, number> = {}
  for (const [id, value] of Object.entries(cart.quantities)) {
    const qty = Math.floor(Number(value))
    if (id && qty > 0) quantities[id] = qty
  }
  try {
    if (Object.keys(quantities).length === 0) localStorage.removeItem(storageKey(userId))
    else localStorage.setItem(storageKey(userId), JSON.stringify({ quantities, note: cart.note }))
  } catch {
    /* ignore quota / private mode */
  }
  notify()
}

export function clearPortalCart(userId: string) {
  try {
    localStorage.removeItem(storageKey(userId))
  } catch {
    /* ignore */
  }
  notify()
}

/** Inserts the cart menu above «ثبت سفارش جدید» when the buyer has items. */
export function withPortalCartMenu(menus: MenuItem[], showCart: boolean): MenuItem[] {
  if (!showCart) return menus
  const next: MenuItem[] = []
  let inserted = false
  for (const item of menus) {
    if (!inserted && item.key === 'portal-new-order') {
      next.push(PORTAL_CART_MENU)
      inserted = true
    }
    next.push(item)
  }
  if (!inserted) next.push(PORTAL_CART_MENU)
  return next
}

export function subscribePortalCart(onChange: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (!event.key || event.key.startsWith(PREFIX)) onChange()
  }
  window.addEventListener('storage', onStorage)
  window.addEventListener(PORTAL_CART_EVENT, onChange)
  return () => {
    window.removeEventListener('storage', onStorage)
    window.removeEventListener(PORTAL_CART_EVENT, onChange)
  }
}
