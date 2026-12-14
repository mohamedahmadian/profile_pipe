import { queryKeys } from '@/hooks/queries'

/** Everything that shows order data; refetched after any order action. */
export const ORDER_KEYS = [
  queryKeys.order,
  queryKeys.orders,
  queryKeys.payments,
  queryKeys.orderDrivers,
  queryKeys.portal,
  queryKeys.queues,
  queryKeys.customers,
] as const
