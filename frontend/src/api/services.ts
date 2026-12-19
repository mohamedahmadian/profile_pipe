import { createCrudApi } from './crud'
import { http, unwrap } from './client'
import type {
  AppSettings,
  AuditLogRecord,
  CityRecord,
  CountryRecord,
  VehicleTypeRecord,
  CustomerRecord,
  CustomersReport,
  DriversReport,
  ManagementOverview,
  OpenOrdersReport,
  PaymentsReport,
  ReceivablesReport,
  VehiclesReport,
  WeighingDailyReport,
  WeighingProductsReport,
  DashboardStats,
  GatewayOtp,
  GatewayPaymentResult,
  GatewaySession,
  GatewayStart,
  LedgerData,
  OrderDetail,
  OrderDriverQueueRecord,
  OrderListRecord,
  PaymentQueueRecord,
  PortalDashboard,
  PortalDriverReport,
  PortalOrderReport,
  PortalPaymentReport,
  PortalMe,
  PortalPaymentRecord,
  PortalProduct,
  PortalProductGroup,
  PriceHistory,
  QueueCounts,
  SalesInfo,
  SalesSettings,
  SalesSummary,
  SavedDriver,
  MeUser,
  Paged,
  PageParams,
  PermissionItem,
  ProductGroupRecord,
  ProductRecord,
  ProvinceRecord,
  RoleRecord,
  SmsLogRecord,
  SmsSendResult,
  SmsSettings,
  UploadedFile,
  UserRecord,
} from '@/types'

export interface UserPayload {
  username: string
  email: string
  fullName: string
  phone?: string
  password?: string
  isActive: boolean
  roleIds?: string[]
}

export interface RolePayload {
  name?: string
  title: string
  description?: string
}

export interface CountryPayload {
  name: string
  nameEn?: string
  code: string
  phoneCode?: string
  isActive: boolean
}

export interface ProvincePayload {
  name: string
  countryId: string
  isActive: boolean
}

export interface CityPayload {
  name: string
  provinceId: string
  isActive: boolean
}

export interface VehicleTypePayload {
  name: string
  isDefault: boolean
  isActive: boolean
}

export interface RegisterPayload {
  type: 'REAL' | 'LEGAL'
  name: string
  phone: string
  password: string
  code?: string
}

export const authApi = {
  login: (body: { username: string; password: string }) =>
    unwrap<{ accessToken: string; refreshToken: string; user: MeUser }>(http.post('/auth/login', body)),
  /** Sends a one-time code by SMS to the account's mobile number (always succeeds, even for unknown accounts). */
  forgotPassword: (username: string) =>
    unwrap<{ resendAfterSeconds: number; expiresInSeconds: number; devCode?: string }>(
      http.post('/auth/forgot-password', { username }),
    ),
  resetPassword: (body: { username: string; code: string; password: string }) =>
    unwrap<null>(http.post('/auth/reset-password', body)),
  /** Customer self-registration, step 1: sends a confirmation code by SMS to the mobile number. */
  registerRequestCode: (phone: string) =>
    unwrap<{ resendAfterSeconds: number; expiresInSeconds: number; devCode?: string }>(
      http.post('/auth/register/request-code', { phone }),
    ),
  /** Step 2: verifies the code, creates the customer + login and returns a session like `login`. */
  register: (body: RegisterPayload) =>
    unwrap<{ accessToken: string; refreshToken: string; user: MeUser }>(http.post('/auth/register', body)),
  me: () => unwrap<MeUser>(http.get('/auth/me')),
  logout: () => unwrap<null>(http.post('/auth/logout')),
}

export const dashboardApi = {
  stats: () => unwrap<DashboardStats>(http.get('/dashboard/stats')),
}

/** Result of "management sets a new password". */
export interface PasswordChangeResult {
  /** The system-generated password (shown once); null when the admin typed it. */
  generatedPassword: string | null
  smsStatus: 'NONE' | 'SENT' | 'FAILED'
  smsError: string | null
}

/** Body of "management sets a new password": no `password` = generate one. */
export interface SetPasswordPayload {
  password?: string
  sendSms: boolean
}

export const usersApi = {
  page: (params: PageParams & { roleId?: string }) => unwrap<Paged<UserRecord>>(http.get('/users', { params })),
  get: (id: string) => unwrap<UserRecord>(http.get(`/users/${id}`)),
  create: (body: UserPayload) => unwrap<UserRecord>(http.post('/users', body)),
  update: (id: string, body: UserPayload) => unwrap<UserRecord>(http.put(`/users/${id}`, body)),
  remove: (id: string) => unwrap<null>(http.delete(`/users/${id}`)),
  assignRoles: (id: string, roleIds: string[]) => unwrap<UserRecord>(http.put(`/users/${id}/roles`, { roleIds })),
  setPassword: (id: string, body: SetPasswordPayload) => unwrap<PasswordChangeResult>(http.post(`/users/${id}/password`, body)),
}

export const rolesApi = {
  /** Every role (for pickers). */
  list: () => unwrap<RoleRecord[]>(http.get('/roles')),
  page: (params: PageParams) => unwrap<Paged<RoleRecord>>(http.get('/roles', { params })),
  create: (body: RolePayload) => unwrap<RoleRecord>(http.post('/roles', body)),
  update: (id: string, body: RolePayload) => unwrap<RoleRecord>(http.put(`/roles/${id}`, body)),
  remove: (id: string) => unwrap<null>(http.delete(`/roles/${id}`)),
  assignPermissions: (id: string, permissionIds: string[]) =>
    unwrap<RoleRecord>(http.put(`/roles/${id}/permissions`, { permissionIds })),
}

export const countriesApi = {
  ...createCrudApi<CountryRecord, CountryPayload>('/countries'),
  list: () => unwrap<CountryRecord[]>(http.get('/countries')),
}

export const provincesApi = {
  ...createCrudApi<ProvinceRecord, ProvincePayload>('/provinces'),
  list: () => unwrap<ProvinceRecord[]>(http.get('/provinces')),
}

export const citiesApi = createCrudApi<CityRecord, CityPayload, { provinceId?: string }>('/cities')

export const vehicleTypesApi = {
  ...createCrudApi<VehicleTypeRecord, VehicleTypePayload>('/vehicle-types'),
  list: () => unwrap<VehicleTypeRecord[]>(http.get('/vehicle-types')),
}

export interface SmsSettingsPayload {
  enabled: boolean
  provider: string
  senderNumber: string
  username: string
  apiKey?: string
}

export const smsApi = {
  getSettings: () => unwrap<SmsSettings>(http.get('/sms/settings')),
  updateSettings: (body: SmsSettingsPayload) => unwrap<SmsSettings>(http.put('/sms/settings', body)),
  send: (body: { recipients: string[]; message: string }) => unwrap<SmsSendResult>(http.post('/sms/send', body)),
  logs: (params: PageParams & { status?: string; from?: string; to?: string }) => unwrap<Paged<SmsLogRecord>>(http.get('/sms/logs', { params })),
}

export const accessApi = {
  permissions: () => unwrap<PermissionItem[]>(http.get('/permissions')),
}

export const settingsApi = {
  getPublic: () => unwrap<AppSettings>(http.get('/settings/public')),
  update: (body: { projectName: string; pageTitle: string; logoFileId: string | null }) =>
    unwrap<AppSettings>(http.put('/settings', body)),
}

export const auditApi = {
  page: (params: PageParams & { success?: boolean; from?: string; to?: string }) =>
    unwrap<Paged<AuditLogRecord>>(http.get('/audit-logs', { params })),
}

export const filesApi = {
  upload: (file: File) => {
    const form = new FormData()
    form.append('file', file)
    return unwrap<UploadedFile>(http.post('/upload', form))
  },
}

export const profileApi = {
  update: (body: { fullName: string; email: string; phone?: string }) => unwrap<MeUser>(http.put('/profile', body)),
  changePassword: (body: { currentPassword: string; newPassword: string; confirmPassword: string }) =>
    unwrap<null>(http.post('/profile/password', body)),
  uploadAvatar: (file: File) => {
    const form = new FormData()
    form.append('file', file)
    return unwrap<MeUser>(http.post('/profile/avatar', form))
  },
}

export interface ProductGroupPayload {
  name: string
  imageFileId: string | null
  isActive: boolean
}

export interface ProductPayload {
  name: string
  groupId: string
  code: string | null
  dimensions: string | null
  thicknessMm: number | null
  lengthM: number | null
  pieceWeightKg: number | null
  piecesPerBundle: number | null
  bundleWeightKg: number | null
  logoFileId: string | null
  imageFileIds: string[]
  isActive: boolean
}

export interface CustomerPayload {
  type: 'REAL' | 'LEGAL'
  name: string
  nationalId: string | null
  economicCode: string | null
  postalCode: string | null
  phone: string
  address: string | null
  notes: string | null
  isActive: boolean
  /** Create only: panel password. Omit it and a random one is set (the customer uses "forgot password"). */
  password?: string
}

export const productGroupsApi = {
  ...createCrudApi<ProductGroupRecord, ProductGroupPayload>('/product-groups'),
  list: () => unwrap<ProductGroupRecord[]>(http.get('/product-groups')),
}

export const productsApi = {
  ...createCrudApi<ProductRecord, ProductPayload, { groupId?: string; activeOnly?: boolean }>('/products'),
  /** Every product with its current price (pickers). */
  list: () => unwrap<ProductRecord[]>(http.get('/products')),
  /** Active products for the given ids (order wizard cart / edit). */
  byIds: (ids: string[]) => unwrap<ProductRecord[]>(http.get('/products', { params: { ids: ids.join(','), activeOnly: true } })),
}

export const customersApi = {
  ...createCrudApi<CustomerRecord, CustomerPayload, { type?: string }>('/customers'),
  /** Every customer (pickers). */
  list: () => unwrap<CustomerRecord[]>(http.get('/customers')),
  /** Creates the buyer's login (username = mobile) or changes its password (typed or generated, optionally by SMS). */
  setAccount: (id: string, body: SetPasswordPayload) => unwrap<PasswordChangeResult>(http.post(`/customers/${id}/account`, body)),
  ledger: (id: string) => unwrap<LedgerData>(http.get(`/ledger/${id}`)),
}

export const pricesApi = {
  /** Active products with their current price. */
  page: (params: PageParams & { groupId?: string }) => unwrap<Paged<ProductRecord>>(http.get('/prices', { params })),
  history: (productId: string, params: { days?: number }) => unwrap<PriceHistory>(http.get(`/prices/history/${productId}`, { params })),
  setGroupPrice: (body: { groupId: string; pricePerKg: number }) => unwrap<null>(http.post('/prices/group', body)),
  /** `pricePerKg: null` removes the product-specific price. */
  setProductPrice: (body: { productId: string; pricePerKg: number | null }) => unwrap<null>(http.post('/prices/product', body)),
}

export interface OrderItemInput {
  productId: string
  bundleCount: number
}

export interface CreateOrderPayload {
  customerId?: string
  items: OrderItemInput[]
  buyerNote?: string | null
}

export interface PaymentPayload {
  method: 'RECEIPT' | 'CREDIT' | 'CASH_CHEQUE'
  amount: number
  referenceNo?: string | null
  receiptFileId?: string | null
  paidAt?: string | null
  description?: string | null
  /** Staff only: record an already verified payment as approved. */
  approve?: boolean
}

export interface DriverPayload {
  name: string
  nationalId?: string | null
  phone: string
  plate: string
  vehicleType?: string | null
}

export interface AddOrderDriverPayload {
  driverId?: string
  driver?: DriverPayload
}

export interface SalesSettingsPayload {
  vatPercent: number
  priceExpiryTime: string
  seller: Partial<SalesInfo['seller']>
  bank: Partial<SalesInfo['bank']>
  proformaNote: string | null
  smsTemplates: Record<string, string>
}

/** Order actions shared by the staff screens (`/orders`) and the buyer panel (`/portal/orders`). */
function orderActions(base: string) {
  return {
    page: (params: PageParams & { status?: string; group?: string; customerId?: string; driverId?: string; from?: string; to?: string; minAmount?: string; maxAmount?: string }) =>
      unwrap<Paged<OrderListRecord>>(http.get(base, { params })),
    get: (id: string) => unwrap<OrderDetail>(http.get(`${base}/${id}`)),
    create: (body: CreateOrderPayload) => unwrap<OrderDetail>(http.post(base, body)),
    /** Buyer panel only: change the items of an order before any payment is registered. */
    update: (id: string, body: CreateOrderPayload) => unwrap<OrderDetail>(http.put(`${base}/${id}`, body)),
    cancel: (id: string, reason?: string) => unwrap<OrderDetail>(http.post(`${base}/${id}/cancel`, { reason })),
    addPayment: (id: string, body: PaymentPayload) => unwrap<OrderDetail>(http.post(`${base}/${id}/payments`, body)),
    updatePayment: (id: string, paymentId: string, body: PaymentPayload) =>
      unwrap<OrderDetail>(http.put(`${base}/${id}/payments/${paymentId}`, body)),
    removePayment: (id: string, paymentId: string) => unwrap<OrderDetail>(http.delete(`${base}/${id}/payments/${paymentId}`)),
    addDriver: (id: string, body: AddOrderDriverPayload) => unwrap<OrderDetail>(http.post(`${base}/${id}/drivers`, body)),
    updateDriver: (id: string, orderDriverId: string, body: DriverPayload) =>
      unwrap<OrderDetail>(http.put(`${base}/${id}/drivers/${orderDriverId}`, body)),
    removeDriver: (id: string, orderDriverId: string) => unwrap<OrderDetail>(http.delete(`${base}/${id}/drivers/${orderDriverId}`)),
  }
}

export const portalOrdersApi = {
  ...orderActions('/portal/orders'),
  /** Opens an online payment session; redirect the buyer to the returned `paymentUrl`. */
  startGatewayPayment: (id: string, amount: number) =>
    unwrap<GatewayStart>(http.post(`/portal/orders/${id}/payments/gateway`, { amount })),
  /** Called with the `Authority` / `Status` the gateway put on the callback URL. */
  verifyGatewayPayment: (authority: string, status?: 'OK' | 'NOK') =>
    unwrap<GatewayPaymentResult>(http.post('/portal/payments/gateway/verify', { authority, status })),
}

export interface GatewayCardPayload {
  pan: string
  cvv2: string
  expMonth: number
  expYear: number
}

/** The payer-facing side of the test payment gateway (public, no login). */
export const gatewayApi = {
  session: (authority: string) => unwrap<GatewaySession>(http.get(`/gateway/sessions/${authority}`)),
  requestOtp: (authority: string, card: GatewayCardPayload) =>
    unwrap<GatewayOtp>(http.post(`/gateway/sessions/${authority}/otp`, card)),
  pay: (authority: string, body: GatewayCardPayload & { pin: string }) =>
    unwrap<GatewaySession>(http.post(`/gateway/sessions/${authority}/pay`, body)),
  cancel: (authority: string) => unwrap<GatewaySession>(http.post(`/gateway/sessions/${authority}/cancel`)),
}

export const ordersApi = {
  ...orderActions('/orders'),
  updateItems: (id: string, items: { itemId: string; approxWeightKg: number }[]) =>
    unwrap<OrderDetail>(http.put(`/orders/${id}/items`, { items })),
  updateNotes: (id: string, body: { financeNote: string | null; loadingFeeNote: string | null }) =>
    unwrap<OrderDetail>(http.put(`/orders/${id}/notes`, body)),
  updateRemittance: (id: string, number: string) => unwrap<OrderDetail>(http.put(`/orders/${id}/remittance`, { number })),
  approvePayment: (paymentId: string, note?: string) => unwrap<OrderDetail>(http.post(`/payments/${paymentId}/approve`, { note })),
  rejectPayment: (paymentId: string, note: string) => unwrap<OrderDetail>(http.post(`/payments/${paymentId}/reject`, { note })),
  revokePayment: (paymentId: string, note: string) => unwrap<OrderDetail>(http.post(`/payments/${paymentId}/revoke`, { note })),
  /** Staff: search the saved drivers of all customers. */
  savedDrivers: (search?: string) => unwrap<SavedDriver[]>(http.get('/drivers', { params: { search: search || undefined } })),
  approveDriver: (id: string, note?: string) => unwrap<OrderDetail>(http.post(`/order-drivers/${id}/approve`, { note })),
  rejectDriver: (id: string, note: string) => unwrap<OrderDetail>(http.post(`/order-drivers/${id}/reject`, { note })),
  weigh: (id: string, body: { orderItemId: string; weightKg: number; ticketFileId?: string | null; note?: string | null }) =>
    unwrap<OrderDetail>(http.post(`/orders/${id}/weighings`, body)),
  removeWeighing: (id: string, orderItemId: string) => unwrap<OrderDetail>(http.delete(`/orders/${id}/weighings/${orderItemId}`)),
  finalize: (id: string) => unwrap<OrderDetail>(http.post(`/orders/${id}/finalize`)),
  releaseExit: (id: string, reason: string) => unwrap<OrderDetail>(http.post(`/orders/${id}/release-exit`, { reason })),
  complete: (id: string) => unwrap<OrderDetail>(http.post(`/orders/${id}/complete`)),
}

export const paymentsApi = {
  page: (params: PageParams & { status?: string }) => unwrap<Paged<PaymentQueueRecord>>(http.get('/payments', { params })),
}

export const orderDriversApi = {
  page: (params: PageParams & { status?: string }) => unwrap<Paged<OrderDriverQueueRecord>>(http.get('/order-drivers', { params })),
}

export const salesApi = {
  info: () => unwrap<SalesInfo>(http.get('/sales/info')),
  getSettings: () => unwrap<SalesSettings>(http.get('/sales-settings')),
  saveSettings: (body: SalesSettingsPayload) => unwrap<SalesSettings>(http.put('/sales-settings', body)),
  summary: (params: { from?: string; to?: string }) => unwrap<SalesSummary>(http.get('/reports/summary', { params })),
  queues: () => unwrap<QueueCounts>(http.get('/reports/queues')),
}

type ReportRange = { from?: string; to?: string }

export const reportsApi = {
  customers: (params: ReportRange) => unwrap<CustomersReport>(http.get('/reports/customers', { params })),
  payments: (params: ReportRange) => unwrap<PaymentsReport>(http.get('/reports/payments', { params })),
  receivables: () => unwrap<ReceivablesReport>(http.get('/reports/receivables')),
  drivers: (params: ReportRange) => unwrap<DriversReport>(http.get('/reports/drivers', { params })),
  vehicles: (params: ReportRange) => unwrap<VehiclesReport>(http.get('/reports/vehicles', { params })),
  weighingDaily: (params: ReportRange) => unwrap<WeighingDailyReport>(http.get('/reports/weighing-daily', { params })),
  weighingProducts: (params: ReportRange) => unwrap<WeighingProductsReport>(http.get('/reports/weighing-products', { params })),
  overview: (params: ReportRange) => unwrap<ManagementOverview>(http.get('/reports/overview', { params })),
  openOrders: () => unwrap<OpenOrdersReport>(http.get('/reports/open-orders')),
}

export const portalApi = {
  me: () => unwrap<PortalMe>(http.get('/portal/me')),
  dashboard: () => unwrap<PortalDashboard>(http.get('/portal/dashboard')),
  ledger: () => unwrap<LedgerData>(http.get('/portal/ledger')),
  products: () => unwrap<PortalProduct[]>(http.get('/portal/products')),
  productsPage: (params: PageParams & { groupId?: string }) => unwrap<Paged<PortalProduct>>(http.get('/portal/products', { params })),
  productsByIds: (ids: string[]) => unwrap<PortalProduct[]>(http.get('/portal/products', { params: { ids: ids.join(',') } })),
  productGroups: () => unwrap<PortalProductGroup[]>(http.get('/portal/product-groups')),
  history: (productId: string, params: { days?: number }) =>
    unwrap<PriceHistory>(http.get(`/portal/products/${productId}/history`, { params })),
  paymentsPage: (params: PageParams & { status?: string; method?: string; invoiceNumber?: string; from?: string; to?: string }) =>
    unwrap<Paged<PortalPaymentRecord>>(http.get('/portal/payments', { params })),
  driverReports: (params: { from?: string; to?: string }) => unwrap<PortalDriverReport>(http.get('/portal/driver-reports', { params })),
  orderReports: (params: { from?: string; to?: string; status?: string; productId?: string; groupId?: string }) =>
    unwrap<PortalOrderReport>(http.get('/portal/order-reports', { params })),
  paymentReports: (params: { from?: string; to?: string; status?: string; method?: string }) =>
    unwrap<PortalPaymentReport>(http.get('/portal/payment-reports', { params })),
  drivers: () => unwrap<SavedDriver[]>(http.get('/portal/drivers')),
  driver: (id: string) => unwrap<SavedDriver>(http.get(`/portal/drivers/${id}`)),
  driverOrders: (id: string, params: PageParams) => unwrap<Paged<OrderListRecord>>(http.get(`/portal/drivers/${id}/orders`, { params })),
  createDriver: (body: DriverPayload) => unwrap<SavedDriver>(http.post('/portal/drivers', body)),
  updateDriver: (id: string, body: DriverPayload) => unwrap<SavedDriver>(http.put(`/portal/drivers/${id}`, body)),
  removeDriver: (id: string) => unwrap<null>(http.delete(`/portal/drivers/${id}`)),
}
