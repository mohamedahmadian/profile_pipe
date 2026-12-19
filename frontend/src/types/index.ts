export interface ApiResponse<T> {
  success: boolean
  data: T
  message?: string
  errors?: Record<string, string>
}

export interface RoleRef {
  id: string
  name: string
  title: string
}

export interface MenuItem {
  id: string
  key: string
  title: string
  icon: string
  path: string
  section: string
  order: number
  isActive?: boolean
}

/** A permission (e.g. "users.create"); `method`/`path` are informational and only set for API-backed ones. */
export interface PermissionItem {
  id: string
  key: string
  method: string | null
  path: string | null
  title: string
  group: string
}

export interface MeUser {
  id: string
  username: string
  email: string
  fullName: string
  phone: string | null
  avatarUrl: string | null
  createdAt: string
  roles: RoleRef[]
  isAdmin: boolean
  permissions: string[]
  menus: MenuItem[]
}

export interface UserRecord {
  id: string
  username: string
  email: string
  fullName: string
  phone: string | null
  isActive: boolean
  avatarUrl: string | null
  roles: RoleRef[]
  createdAt: string
  updatedAt: string
}

export interface RoleRecord {
  id: string
  name: string
  title: string
  description: string | null
  isSystem: boolean
  /** Super-admin roles implicitly hold every permission. */
  isSuperAdmin: boolean
  userCount: number
  permissionIds: string[]
  createdAt: string
  updatedAt: string
}

export interface AppSettings {
  projectName: string
  pageTitle: string
  logoFileId: string | null
  logoUrl: string | null
}

export interface DashboardStats {
  totalUsers: number
  activeUsers: number
  inactiveUsers: number
  totalRoles: number
  totalMenus: number
  totalPermissions: number
  recentUsers: UserRecord[]
  roleDistribution: { id: string; title: string; count: number }[]
}

export interface AuditLogRecord {
  id: string
  userId: string | null
  username: string | null
  action: string
  title: string
  summary: string | null
  entity: string | null
  entityId: string | null
  method: string
  path: string
  statusCode: number
  success: boolean
  errorMessage: string | null
  ip: string | null
  userAgent: string | null
  details: Record<string, unknown> | null
  createdAt: string
}

export interface UploadedFile {
  id: string
  originalName: string
  mimeType: string
  size: number
  url: string
  createdAt: string
}

export interface CountryRecord {
  id: string
  name: string
  nameEn: string | null
  code: string
  phoneCode: string | null
  isActive: boolean
  provinceCount: number
  createdAt: string
  updatedAt: string
}

export interface ProvinceRecord {
  id: string
  name: string
  isActive: boolean
  countryId: string
  countryName: string
  cityCount: number
  createdAt: string
  updatedAt: string
}

export interface CityRecord {
  id: string
  name: string
  isActive: boolean
  provinceId: string
  provinceName: string
  countryId: string
  countryName: string
  createdAt: string
  updatedAt: string
}

export interface VehicleTypeRecord {
  id: string
  name: string
  isDefault: boolean
  isActive: boolean
  createdAt: string
  updatedAt: string
}

export type SmsStatus = 'LOGGED' | 'SENT' | 'FAILED'

export interface SmsLogRecord {
  id: string
  userId: string | null
  username: string | null
  recipient: string
  message: string
  status: SmsStatus
  provider: string
  sender: string | null
  source: string
  providerMessageId: string | null
  errorMessage: string | null
  createdAt: string
}

export interface SmsSettings {
  enabled: boolean
  provider: string
  senderNumber: string
  username: string
  hasApiKey: boolean
  providers: { value: string; label: string }[]
}

export interface SmsSendResult {
  total: number
  succeeded: number
  failed: number
  results: SmsLogRecord[]
}

export interface Paged<T> {
  items: T[]
  page: number
  pageSize: number
  total: number
  totalPages: number
}

export interface PageParams {
  page: number
  pageSize: number
  search?: string
  sortBy?: string
  sortDir?: 'asc' | 'desc'
}

export interface ProductGroupRecord {
  id: string
  name: string
  imageFileId: string | null
  imageUrl: string | null
  isActive: boolean
  productCount: number
  createdAt: string
  updatedAt: string
}

export type PriceSource = 'PRODUCT' | 'GROUP'

export interface ProductImage {
  id: string
  url: string
}

export interface ProductRecord {
  id: string
  name: string
  code: string | null
  groupId: string
  groupName: string
  /** Picture of the product's group (shown when the product has no picture of its own). */
  groupImageUrl: string | null
  dimensions: string | null
  thicknessMm: number | null
  lengthM: number | null
  pieceWeightKg: number | null
  piecesPerBundle: number | null
  bundleWeightKg: number | null
  /** Main picture of the product. */
  logoFileId: string | null
  logoUrl: string | null
  /** Extra pictures showing other details of the product. */
  images: ProductImage[]
  isActive: boolean
  /** Current price (rial per kg), `null` when neither the product nor its group has a price. */
  pricePerKg: number | null
  priceSource: PriceSource | null
  priceEffectiveAt: string | null
  createdAt: string
  updatedAt: string
}

export type CustomerType = 'REAL' | 'LEGAL'

export interface CustomerRecord {
  id: string
  type: CustomerType
  name: string
  nationalId: string | null
  economicCode: string | null
  postalCode: string | null
  phone: string
  address: string | null
  notes: string | null
  isActive: boolean
  hasAccount: boolean
  createdAt: string
  updatedAt: string
}

// ------------------------------------------------------------ sales orders

export type OrderStatus =
  | 'AWAITING_PAYMENT'
  | 'PAYMENT_REVIEW'
  | 'REMITTANCE_ISSUED'
  | 'LOADING'
  | 'AWAITING_SETTLEMENT'
  | 'EXIT_ALLOWED'
  | 'COMPLETED'
  | 'CANCELED'

export type PaymentMethod = 'RECEIPT' | 'GATEWAY' | 'CREDIT' | 'CASH_CHEQUE'
export type PaymentStatus = 'PENDING' | 'APPROVED' | 'REJECTED'
export type DriverStatus = 'PENDING' | 'APPROVED' | 'REJECTED'

export interface OrderListRecord {
  id: string
  number: number
  status: OrderStatus
  statusTitle: string
  customerId: string
  customerName: string
  customerPhone: string
  itemsSummary: string[]
  itemCount: number
  bundleCount: number
  approxWeightKg: number
  actualWeightKg: number | null
  payableAmount: number
  finalPayable: number | null
  paidAmount: number
  remittanceNumber: string | null
  driverCount: number
  pendingDriverCount: number
  approvedDriverCount: number
  weighedItemCount: number
  createdAt: string
}

export interface ItemWeighing {
  id: string
  weightKg: number
  ticketUrl: string | null
  note: string | null
  updatedAt: string
}

export interface OrderItemRecord {
  id: string
  productId: string
  productName: string
  productLogoUrl: string | null
  bundleCount: number
  pricePerKg: number
  bundleWeightKg: number
  approxWeightKg: number
  approxAmount: number
  actualWeightKg: number | null
  finalAmount: number | null
  /** Exact weight recorded at the weighbridge (also copied to `actualWeightKg`). */
  weighing: ItemWeighing | null
}

export interface OrderPaymentRecord {
  id: string
  kind: 'PREPAY' | 'EXTRA'
  method: PaymentMethod
  amount: number
  status: PaymentStatus
  referenceNo: string | null
  receiptFileId: string | null
  receiptUrl: string | null
  /** Online payments: masked card (603799******1234). */
  cardPan: string | null
  paidAt: string | null
  description: string | null
  reviewNote: string | null
  reviewedAt: string | null
  createdAt: string
}

export type GatewayStatus = 'INIT' | 'PAID' | 'VERIFIED' | 'FAILED' | 'CANCELED' | 'EXPIRED' | 'REVERSED'

/** A payment session of the (test) online gateway, as shown on the gateway page. */
export interface GatewaySession {
  authority: string
  status: GatewayStatus
  /** Rial. */
  amount: number
  description: string
  merchantRef: string | null
  mobileMasked: string | null
  expiresAt: string
  serverTime: string
  otpResendAt: string | null
  otpExpiresAt: string | null
  failReason: string | null
  refId: string | null
  traceNo: string | null
  cardPan: string | null
  bankName: string | null
  /** Where to send the payer back to the shop once the session is over. */
  redirectUrl: string | null
  limits: { minAmount: number; maxAmount: number; maxAttempts: number }
  testCards: { pan: string; title: string; success: boolean }[]
}

export interface GatewayOtp {
  message: string
  bankName: string | null
  sentAt: string
  expiresAt: string
  resendAt: string
  /** Test mode only. */
  testOtp: string
}

export interface GatewayStart {
  authority: string
  paymentUrl: string
  amount: number
}

/** Outcome shown on the page the buyer returns to from the gateway. */
export interface GatewayPaymentResult {
  success: boolean
  message: string
  orderId: string
  orderNumber: number
  authority: string
  amount: number
  refId: string | null
  traceNo: string | null
  cardPan: string | null
  bankName: string | null
  paidAt: string | null
}

export interface OrderDriverRecord {
  id: string
  name: string
  nationalId: string | null
  phone: string
  plate: string
  vehicleType: string | null
  status: DriverStatus
  reviewNote: string | null
  reviewedAt: string | null
  createdAt: string
}

export interface OrderEventRecord {
  id: string
  status: OrderStatus | null
  title: string
  note: string | null
  actorName: string | null
  createdAt: string
}

export interface OrderDetail {
  id: string
  number: number
  status: OrderStatus
  statusTitle: string
  customer: {
    id: string
    type: CustomerType
    name: string
    phone: string
    nationalId: string | null
    economicCode: string | null
    postalCode: string | null
    address: string | null
    /** Positive = the seller owes the buyer, negative = the buyer owes the seller. */
    balance: number | null
  }
  createdByName: string | null
  createdAt: string
  priceExpiresAt: string | null
  isPriceExpired: boolean
  vatPercent: number
  approxWeightKg: number
  subtotal: number
  vatAmount: number
  payableAmount: number
  actualWeightKg: number | null
  finalSubtotal: number | null
  finalVatAmount: number | null
  finalPayable: number | null
  finalizedAt: string | null
  weighingsTotalKg: number
  approvedPaid: number
  pendingPaid: number
  /** Amount still owed (positive) or overpaid (negative) against the final amount, or the pre-invoice before weighing. */
  balance: number
  financeNote: string | null
  loadingFeeNote: string | null
  buyerNote: string | null
  remittanceNumber: string | null
  remittanceIssuedAt: string | null
  exitReleasedAt: string | null
  exitReleaseReason: string | null
  completedAt: string | null
  canceledAt: string | null
  cancelReason: string | null
  items: OrderItemRecord[]
  payments: OrderPaymentRecord[]
  drivers: OrderDriverRecord[]
  events: OrderEventRecord[]
}

export interface PaymentQueueRecord {
  id: string
  orderId: string
  orderNumber: number
  customerName: string
  orderPayable: number
  kind: 'PREPAY' | 'EXTRA'
  method: PaymentMethod
  amount: number
  status: PaymentStatus
  referenceNo: string | null
  receiptUrl: string | null
  description: string | null
  reviewNote: string | null
  createdAt: string
}

/** One payment of the signed-in buyer, listed on «پرداختی‌ها». */
export interface PortalPaymentRecord {
  id: string
  orderId: string
  orderNumber: number
  remittanceNumber: string | null
  orderPayable: number
  kind: 'PREPAY' | 'EXTRA'
  method: PaymentMethod
  amount: number
  status: PaymentStatus
  referenceNo: string | null
  receiptUrl: string | null
  description: string | null
  reviewNote: string | null
  createdAt: string
}

export interface OrderDriverQueueRecord {
  id: string
  orderId: string
  orderNumber: number
  remittanceNumber: string | null
  customerName: string
  name: string
  nationalId: string | null
  phone: string
  plate: string
  vehicleType: string | null
  status: DriverStatus
  reviewNote: string | null
  createdAt: string
}

export interface SavedDriver {
  id: string
  name: string
  nationalId: string | null
  phone: string
  plate: string
  vehicleType: string | null
  /** Distinct orders this driver was assigned to (buyer panel list). */
  tripCount?: number
  /** Only on the staff lookup (staff see the drivers of every customer). */
  customerName?: string
}

export interface PortalProduct {
  id: string
  name: string
  groupId: string
  groupName: string
  groupImageUrl: string | null
  dimensions: string | null
  piecesPerBundle: number | null
  bundleWeightKg: number | null
  logoUrl: string | null
  imageUrls: string[]
  pricePerKg: number | null
  priceEffectiveAt: string | null
  orderable: boolean
}

export interface PortalProductGroup {
  id: string
  name: string
}

export interface PortalMe {
  id: string
  type: CustomerType
  name: string
  phone: string
  nationalId: string | null
  economicCode: string | null
  postalCode: string | null
  address: string | null
  balance: number
}

export interface PortalDashboard {
  customer: { name: string; balance: number }
  counts: { total: number; active: number; completed: number; canceled: number }
  totals: { amount: number; weightKg: number; last30Amount: number; last30Orders: number; firstOrderAt: string | null }
  byStatus: { status: OrderStatus; title: string; count: number }[]
  weekly: { from: string; orders: number; amount: number }[]
  topProducts: { productId: string; name: string; bundleCount: number; weightKg: number; amount: number }[]
  attention: { kind: 'PAY' | 'DRIVER' | 'SETTLE'; orderId: string; orderNumber: number; amount: number | null; expiresAt: string | null }[]
  savedDrivers: number
}

export interface LedgerData {
  balance: number
  entries: { id: string; type: 'CREDIT' | 'DEBIT'; amount: number; description: string | null; orderNumber: number | null; createdAt: string }[]
}

export interface PriceHistory {
  product: { id: string; name: string }
  from: string
  to: string
  /** `start` = price at the beginning of the period, `change` = a real change, `end` = closing marker (not a change). */
  points: { at: string; pricePerKg: number; source: 'PRODUCT' | 'GROUP'; kind: 'start' | 'change' | 'end' }[]
}

export interface SalesInfo {
  vatPercent: number
  priceExpiryTime: string
  seller: { name: string; nationalId: string; economicCode: string; postalCode: string; phone: string; address: string }
  bank: { name: string; owner: string; account: string; sheba: string }
  proformaNote: string
}

export interface SalesSettings extends SalesInfo {
  smsTemplates: { key: string; title: string; template: string; defaultTemplate: string }[]
}

export interface SalesSummary {
  from: string
  to: string
  totals: { orders: number; amount: number; weightKg: number }
  daily: { day: string; orders: number; amount: number; weight: number }[]
  topCustomers: { id: string; name: string; orders: number; amount: number; weight: number }[]
  byStatus: { status: OrderStatus; count: number }[]
  receivables: { customerCredit: number; customerDebt: number }
}

export interface QueueCounts {
  pendingPayments: number
  pendingDrivers: number
  loading: number
  awaitingSettlement: number
  exitAllowed: number
}

// ---- Unit reports
interface ReportPeriod {
  from: string
  to: string
}

export interface CustomersReport extends ReportPeriod {
  totals: { customers: number; orders: number; amount: number; weightKg: number }
  items: { id: string; name: string; orders: number; amount: number; weight: number; lastOrderAt: string; balance: number }[]
}

export interface PaymentsReport extends ReportPeriod {
  totals: {
    approvedAmount: number
    approvedCount: number
    pendingAmount: number
    pendingCount: number
    rejectedAmount: number
    rejectedCount: number
  }
  byMethod: { method: PaymentMethod; status: PaymentStatus; count: number; amount: number }[]
  daily: { day: string; count: number; amount: number }[]
}

export interface ReceivablesReport {
  totals: { customerCredit: number; customerDebt: number; creditors: number; debtors: number }
  items: { id: string; name: string; balance: number; lastEntryAt: string }[]
}

export interface DriversReport extends ReportPeriod {
  totals: { total: number; approved: number; rejected: number; pending: number }
  daily: { day: string; total: number; approved: number; rejected: number; pending: number }[]
}

/** Buyer-panel report: the signed-in customer's own payments, with optional status / method filters. */
export interface PortalPaymentReport extends ReportPeriod {
  totals: {
    count: number
    amount: number
    approvedCount: number
    approvedAmount: number
    pendingCount: number
    pendingAmount: number
    rejectedCount: number
    rejectedAmount: number
    avgAmount: number
  }
  daily: { day: string; count: number; amount: number; approvedAmount: number }[]
  byStatus: { status: PaymentStatus; title: string; count: number; amount: number }[]
  byMethod: { method: PaymentMethod; title: string; count: number; amount: number }[]
  items: {
    id: string
    orderId: string
    orderNumber: number
    remittanceNumber: string | null
    orderPayable: number
    kind: string
    method: PaymentMethod
    amount: number
    status: PaymentStatus
    statusTitle: string
    methodTitle: string
    referenceNo: string | null
    createdAt: string
    paidAt: string | null
  }[]
}

/** Buyer-panel report: the signed-in customer's own orders, with optional status / product filters. */
export interface PortalOrderReport extends ReportPeriod {
  totals: {
    orders: number
    completed: number
    open: number
    canceled: number
    amount: number
    paidAmount: number
    remaining: number
    weightKg: number
    avgAmount: number
    avgWeightKg: number
    topProductName: string | null
    topProductAmount: number
  }
  daily: { day: string; orders: number; amount: number; weightKg: number; completed: number }[]
  byStatus: { status: OrderStatus; title: string; count: number; amount: number; weightKg: number }[]
  byProduct: { productId: string; productName: string; groupId: string; groupName: string; orders: number; bundles: number; weightKg: number; amount: number }[]
  byGroup: { groupId: string; groupName: string; orders: number; weightKg: number; amount: number }[]
  items: {
    id: string
    number: number
    status: OrderStatus
    statusTitle: string
    createdAt: string
    amount: number
    paidAmount: number
    weightKg: number
    itemsSummary: string[]
    remittanceNumber: string | null
  }[]
}

/** Buyer-panel report: performance of the signed-in customer's own drivers. */
export interface PortalDriverReport extends ReportPeriod {
  totals: {
    drivers: number
    trips: number
    approved: number
    rejected: number
    pending: number
    completed: number
    active: number
    weightKg: number
    avgTrips: number
    topDriverName: string | null
    topDriverTrips: number
  }
  daily: { day: string; trips: number; approved: number; rejected: number; pending: number }[]
  ranking: { id: string | null; name: string; plate: string; trips: number; weightKg: number }[]
  byVehicleType: { type: string; trips: number; drivers: number }[]
  items: {
    id: string | null
    name: string
    plate: string
    phone: string
    vehicleType: string | null
    trips: number
    approved: number
    rejected: number
    pending: number
    completed: number
    active: number
    weightKg: number
    lastAt: string | null
  }[]
}

export interface VehiclesReport extends ReportPeriod {
  totals: { vehicles: number; trips: number }
  items: {
    plate: string
    name: string
    phone: string
    vehicleType: string | null
    trips: number
    approved: number
    rejected: number
    pending: number
    lastAt: string
  }[]
}

export interface WeighingDailyReport extends ReportPeriod {
  totals: { weighings: number; orders: number; weightKg: number }
  daily: { day: string; weighings: number; orders: number; weight: number }[]
}

export interface WeighingProductsReport extends ReportPeriod {
  totals: { products: number; weighings: number; weightKg: number }
  items: { productName: string; weighings: number; weight: number; amount: number }[]
}

export interface ManagementOverview extends ReportPeriod {
  queues: QueueCounts
  sales: { orders: number; amount: number; weightKg: number }
  finance: PaymentsReport['totals'] & { customerCredit: number; customerDebt: number }
  drivers: DriversReport['totals']
  weighbridge: WeighingDailyReport['totals']
}

export interface OpenOrdersReport {
  totals: { orders: number; amount: number }
  byStatus: { status: OrderStatus; count: number; amount: number; oldestHours: number }[]
  items: {
    id: string
    number: number
    customer: string
    status: OrderStatus
    amount: number
    createdAt: string
    updatedAt: string
    ageHours: number
  }[]
}
