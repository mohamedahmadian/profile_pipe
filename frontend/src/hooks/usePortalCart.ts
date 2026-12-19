import { useCallback, useSyncExternalStore } from 'react'
import { useAuth } from '@/context/AuthContext'
import { useIsBuyer } from '@/hooks/useIsBuyer'
import { cartItemCount, loadPortalCart, subscribePortalCart, type PortalCart } from '@/lib/portalCart'

const empty: PortalCart = { quantities: {}, note: '' }

let cachedUserId = ''
let cachedRaw = ''
let cachedCart: PortalCart = empty

function readCart(userId: string): PortalCart {
  const cart = loadPortalCart(userId)
  const raw = JSON.stringify(cart)
  if (cachedUserId === userId && cachedRaw === raw) return cachedCart
  cachedUserId = userId
  cachedRaw = raw
  cachedCart = cart
  return cachedCart
}

/** Live buyer cart from localStorage; empty for staff and signed-out users. */
export function usePortalCart() {
  const { user } = useAuth()
  const isBuyer = useIsBuyer()
  const userId = isBuyer ? user?.id : undefined

  const subscribe = useCallback((onChange: () => void) => subscribePortalCart(onChange), [])
  const cart = useSyncExternalStore(
    subscribe,
    () => (userId ? readCart(userId) : empty),
    () => empty,
  )

  return { cart, itemCount: cartItemCount(cart), hasItems: cartItemCount(cart) > 0 }
}
