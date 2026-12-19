import { useQuery } from '@tanstack/react-query'
import { accessApi, countriesApi, dashboardApi, productGroupsApi, provincesApi, rolesApi, vehicleTypesApi } from '@/api/services'

export const queryKeys = {
  users: ['users'] as const,
  roles: ['roles'] as const,
  permissions: ['permissions'] as const,
  dashboard: ['dashboard'] as const,
  countries: ['countries'] as const,
  provinces: ['provinces'] as const,
  cities: ['cities'] as const,
  vehicleTypes: ['vehicle-types'] as const,
  productGroups: ['product-groups'] as const,
  products: ['products'] as const,
  prices: ['prices'] as const,
  customers: ['customers'] as const,
  orders: ['orders'] as const,
  order: ['order'] as const,
  payments: ['payments'] as const,
  orderDrivers: ['order-drivers'] as const,
  portal: ['portal'] as const,
  salesInfo: ['sales-info'] as const,
  salesSettings: ['sales-settings'] as const,
  queues: ['queues'] as const,
  reports: ['reports'] as const,
}

export const useRoles = () => useQuery({ queryKey: queryKeys.roles, queryFn: rolesApi.list })
export const usePermissions = (enabled = true) => useQuery({ queryKey: queryKeys.permissions, queryFn: accessApi.permissions, enabled })
export const useDashboard = () => useQuery({ queryKey: queryKeys.dashboard, queryFn: dashboardApi.stats })
export const useCountries = (enabled = true) => useQuery({ queryKey: queryKeys.countries, queryFn: countriesApi.list, enabled })
export const useProvinces = (enabled = true) => useQuery({ queryKey: queryKeys.provinces, queryFn: provincesApi.list, enabled })
export const useProductGroups = (enabled = true) =>
  useQuery({ queryKey: queryKeys.productGroups, queryFn: productGroupsApi.list, enabled })
export const useVehicleTypes = (enabled = true) =>
  useQuery({ queryKey: queryKeys.vehicleTypes, queryFn: vehicleTypesApi.list, enabled })
