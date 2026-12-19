import { lazy, Suspense, type ReactElement } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { AppLayout } from '@/components/layout/AppLayout'
import { HomeRedirect, ProtectedRoute, RequireAuth } from '@/components/layout/Guards'
import { PageSkeleton } from '@/components/ui/Feedback'
import { ForbiddenPage, NotFoundPage } from '@/pages/StatusPages'

const LoginPage = lazy(() => import('@/pages/LoginPage'))
const ForgotPasswordPage = lazy(() => import('@/pages/ForgotPasswordPage'))
const DashboardPage = lazy(() => import('@/pages/DashboardPage'))
const UsersPage = lazy(() => import('@/pages/users/UsersPage'))
const UserDetailPage = lazy(() => import('@/pages/users/UserDetailPage'))
const UserRolesPage = lazy(() => import('@/pages/users/UserRolesPage'))
const RolesPage = lazy(() => import('@/pages/roles/RolesPage'))
const RoleDetailPage = lazy(() => import('@/pages/roles/RoleDetailPage'))
const RolePermissionsPage = lazy(() => import('@/pages/roles/RolePermissionsPage'))
const CountriesPage = lazy(() => import('@/pages/base/CountriesPage'))
const ProvincesPage = lazy(() => import('@/pages/base/ProvincesPage'))
const CitiesPage = lazy(() => import('@/pages/base/CitiesPage'))
const VehicleTypesPage = lazy(() => import('@/pages/base/VehicleTypesPage'))
const ProductGroupsPage = lazy(() => import('@/pages/catalog/ProductGroupsPage'))
const ProductsPage = lazy(() => import('@/pages/catalog/ProductsPage'))
const PricingPage = lazy(() => import('@/pages/catalog/PricingPage'))
const CustomersPage = lazy(() => import('@/pages/customers/CustomersPage'))
const OrdersPage = lazy(() => import('@/pages/sales/OrdersPage'))
const NewOrderPage = lazy(() => import('@/pages/sales/NewOrderPage'))
const OrderDetailPage = lazy(() => import('@/pages/sales/OrderDetailPage'))
const OrderPrintPage = lazy(() => import('@/pages/sales/OrderPrintPage'))
const PaymentsQueuePage = lazy(() => import('@/pages/sales/PaymentsQueuePage'))
const OrderDriversPage = lazy(() => import('@/pages/sales/OrderDriversPage'))
const SalesReportsPage = lazy(() => import('@/pages/reports/SalesReportsPage'))
const CustomersReportPage = lazy(() => import('@/pages/reports/CustomersReportPage'))
const PaymentsReportPage = lazy(() => import('@/pages/reports/PaymentsReportPage'))
const ReceivablesReportPage = lazy(() => import('@/pages/reports/ReceivablesReportPage'))
const DriversReportPage = lazy(() => import('@/pages/reports/DriversReportPage'))
const VehiclesReportPage = lazy(() => import('@/pages/reports/VehiclesReportPage'))
const WeighingDailyReportPage = lazy(() => import('@/pages/reports/WeighingDailyReportPage'))
const WeighingProductsReportPage = lazy(() => import('@/pages/reports/WeighingProductsReportPage'))
const OverviewReportPage = lazy(() => import('@/pages/reports/OverviewReportPage'))
const OpenOrdersReportPage = lazy(() => import('@/pages/reports/OpenOrdersReportPage'))
const SalesSettingsPage = lazy(() => import('@/pages/sales/SalesSettingsPage'))
const PortalDashboardPage = lazy(() => import('@/pages/portal/PortalDashboardPage'))
const PortalProductsPage = lazy(() => import('@/pages/portal/PortalProductsPage'))
const PortalOrdersPage = lazy(() => import('@/pages/portal/PortalOrdersPage'))
const PortalNewOrderPage = lazy(() => import('@/pages/portal/PortalNewOrderPage'))
const PortalOrderDetailPage = lazy(() => import('@/pages/portal/PortalOrderDetailPage'))
const PortalEditOrderPage = lazy(() => import('@/pages/portal/PortalEditOrderPage'))
const PortalDriversPage = lazy(() => import('@/pages/portal/PortalDriversPage'))
const PortalDriverHistoryPage = lazy(() => import('@/pages/portal/PortalDriverHistoryPage'))
const PortalDriverReportsPage = lazy(() => import('@/pages/portal/PortalDriverReportsPage'))
const PortalOrderReportsPage = lazy(() => import('@/pages/portal/PortalOrderReportsPage'))
const PortalAccountPage = lazy(() => import('@/pages/portal/PortalAccountPage'))
const PortalPaymentsPage = lazy(() => import('@/pages/portal/PortalPaymentsPage'))
const PortalPaymentReportsPage = lazy(() => import('@/pages/portal/PortalPaymentReportsPage'))
const PaymentResultPage = lazy(() => import('@/pages/portal/PaymentResultPage'))
const GatewayPayPage = lazy(() => import('@/pages/gateway/GatewayPayPage'))
const SmsSettingsPage = lazy(() => import('@/pages/sms/SmsSettingsPage'))
const SmsSendPage = lazy(() => import('@/pages/sms/SmsSendPage'))
const SmsLogsPage = lazy(() => import('@/pages/sms/SmsLogsPage'))
const AuditLogsPage = lazy(() => import('@/pages/AuditLogsPage'))
const SettingsPage = lazy(() => import('@/pages/SettingsPage'))
const ProfilePage = lazy(() => import('@/pages/ProfilePage'))

/** Permission-protected route: shows the 403 page unless the user holds the permission (buyers go to the portal dashboard). */
const guarded = (permission: string | string[], element: ReactElement) => (
  <ProtectedRoute permission={permission}>{element}</ProtectedRoute>
)

export default function App() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-5xl p-8"><PageSkeleton /></div>}>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        {/* The (test) payment gateway page: public, like the page of a real bank gateway. */}
        <Route path="/gateway/pay/:authority" element={<GatewayPayPage />} />
        <Route
          path="/print/orders/:id/:kind"
          element={
            <RequireAuth>
              <OrderPrintPage />
            </RequireAuth>
          }
        />
        <Route
          element={
            <RequireAuth>
              <AppLayout />
            </RequireAuth>
          }
        >
          <Route index element={<HomeRedirect />} />
          <Route path="/dashboard" element={guarded('dashboard.view', <DashboardPage />)} />
          <Route path="/users" element={guarded('users.list', <UsersPage />)} />
          <Route path="/users/:id" element={guarded('users.view', <UserDetailPage />)} />
          <Route path="/roles" element={guarded('roles.list', <RolesPage />)} />
          <Route path="/roles/:id" element={guarded('roles.list', <RoleDetailPage />)} />
          <Route path="/user-roles" element={guarded('users.assignRoles', <UserRolesPage />)} />
          <Route path="/role-permissions" element={guarded(['roles.list', 'permissions.list'], <RolePermissionsPage />)} />
          <Route path="/settings" element={guarded('settings.update', <SettingsPage />)} />
          <Route path="/countries" element={guarded('countries.list', <CountriesPage />)} />
          <Route path="/provinces" element={guarded('provinces.list', <ProvincesPage />)} />
          <Route path="/cities" element={guarded('cities.list', <CitiesPage />)} />
          <Route path="/vehicle-types" element={guarded('vehicle-types.list', <VehicleTypesPage />)} />
          <Route path="/product-groups" element={guarded('product-groups.list', <ProductGroupsPage />)} />
          <Route path="/products" element={guarded('products.list', <ProductsPage />)} />
          <Route path="/prices" element={guarded('prices.list', <PricingPage />)} />
          <Route path="/customers" element={guarded('customers.list', <CustomersPage />)} />
          <Route path="/orders" element={guarded('orders.list', <OrdersPage />)} />
          <Route path="/orders/new" element={guarded('orders.create', <NewOrderPage />)} />
          <Route path="/orders/:id" element={guarded('orders.view', <OrderDetailPage />)} />
          <Route path="/payments" element={guarded('payments.list', <PaymentsQueuePage />)} />
          <Route path="/order-drivers" element={guarded('order-drivers.list', <OrderDriversPage />)} />
          <Route path="/scale" element={guarded('weighing.list', <OrdersPage preset="scale" />)} />
          <Route path="/sales-reports" element={guarded('reports.view', <SalesReportsPage />)} />
          <Route path="/reports/customers" element={guarded('reports.view', <CustomersReportPage />)} />
          <Route path="/reports/payments" element={guarded('reports.finance', <PaymentsReportPage />)} />
          <Route path="/reports/receivables" element={guarded('reports.finance', <ReceivablesReportPage />)} />
          <Route path="/reports/drivers" element={guarded('reports.drivers', <DriversReportPage />)} />
          <Route path="/reports/vehicles" element={guarded('reports.drivers', <VehiclesReportPage />)} />
          <Route path="/reports/weighing-daily" element={guarded('reports.weighing', <WeighingDailyReportPage />)} />
          <Route path="/reports/weighing-products" element={guarded('reports.weighing', <WeighingProductsReportPage />)} />
          <Route path="/reports/overview" element={guarded('reports.management', <OverviewReportPage />)} />
          <Route path="/reports/open-orders" element={guarded('reports.management', <OpenOrdersReportPage />)} />
          
          <Route path="/sales-settings" element={guarded('sales.settings', <SalesSettingsPage />)} />
          <Route path="/portal" element={<Navigate to="/portal/dashboard" replace />} />
          <Route path="/portal/dashboard" element={guarded('portal.access', <PortalDashboardPage />)} />
          <Route path="/portal/products" element={guarded('portal.access', <PortalProductsPage />)} />
          <Route path="/portal/orders" element={guarded('portal.access', <PortalOrdersPage />)} />
          <Route path="/portal/order-reports" element={guarded('portal.access', <PortalOrderReportsPage />)} />
          <Route path="/portal/orders/new" element={guarded('portal.access', <PortalNewOrderPage />)} />
          <Route path="/portal/cart" element={guarded('portal.access', <PortalNewOrderPage />)} />
          <Route path="/portal/orders/:id" element={guarded('portal.access', <PortalOrderDetailPage />)} />
          <Route path="/portal/orders/:id/edit" element={guarded('portal.access', <PortalEditOrderPage />)} />
          <Route path="/portal/drivers" element={guarded('portal.access', <PortalDriversPage />)} />
          <Route path="/portal/drivers/:id/history" element={guarded('portal.access', <PortalDriverHistoryPage />)} />
          <Route path="/portal/driver-reports" element={guarded('portal.access', <PortalDriverReportsPage />)} />
          <Route path="/portal/account" element={guarded('portal.access', <PortalAccountPage />)} />
          <Route path="/portal/payments" element={guarded('portal.access', <PortalPaymentsPage />)} />
          <Route path="/portal/payment-reports" element={guarded('portal.access', <PortalPaymentReportsPage />)} />
          <Route path="/payment/callback" element={guarded('portal.access', <PaymentResultPage />)} />
          <Route path="/sms/settings" element={guarded('sms.settings.view', <SmsSettingsPage />)} />
          <Route path="/sms/send" element={guarded('sms.send', <SmsSendPage />)} />
          <Route path="/sms/logs" element={guarded('sms.logs.list', <SmsLogsPage />)} />
          <Route path="/audit-logs" element={guarded('audit.list', <AuditLogsPage />)} />
          <Route path="/profile" element={<ProfilePage tab="profile" />} />
          <Route path="/profile/password" element={<ProfilePage tab="password" />} />
          <Route path="/403" element={<ForbiddenPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
        <Route path="/home" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  )
}
