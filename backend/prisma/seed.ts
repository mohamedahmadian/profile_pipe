import { PrismaClient } from '@prisma/client'
import bcrypt from 'bcryptjs'
import { IRAN, IRAN_PROVINCES } from './iran-data'

try {
  process.loadEnvFile?.()
} catch {
  // .env is optional when variables are provided by the environment
}

const prisma = new PrismaClient()

const MENUS = [
  { key: 'dashboard', title: 'داشبورد', icon: 'LayoutDashboard', path: '/dashboard', section: 'عمومی', order: 0, permission: 'dashboard.view' },
  // Unit: sales (1-10)
  { key: 'orders', title: 'سفارش‌ها', icon: 'ShoppingCart', path: '/orders', section: 'واحد فروش', order: 1, permission: 'orders.list' },
  { key: 'prices', title: 'قیمت‌گذاری روزانه', icon: 'Tag', path: '/prices', section: 'واحد فروش', order: 2, permission: 'prices.list' },
  { key: 'sales-settings', title: 'تنظیمات فروش', icon: 'Cog', path: '/sales-settings', section: 'واحد فروش', order: 6, permission: 'sales.settings' },
  { key: 'sales-reports', title: 'گزارش فروش', icon: 'BarChart3', path: '/sales-reports', section: 'واحد فروش', order: 8, permission: 'reports.view' },
  // Customers (own group, 10)
  { key: 'customers', title: 'مشتریان', icon: 'Briefcase', path: '/customers', section: 'مشتریان', order: 10, permission: 'customers.list' },
  { key: 'report-customers', title: 'گزارش مشتریان', icon: 'PieChart', path: '/reports/customers', section: 'مشتریان', order: 11, permission: 'reports.view' },
  // Unit: finance / accounting (12-20)
  { key: 'payments', title: 'پرداخت‌ها', icon: 'Wallet', path: '/payments', section: 'واحد مالی', order: 12, permission: 'payments.list' },
  { key: 'report-payments', title: 'گزارش پرداخت‌ها', icon: 'Receipt', path: '/reports/payments', section: 'واحد مالی', order: 18, permission: 'reports.finance' },
  { key: 'report-receivables', title: 'گزارش بدهکاران و بستانکاران', icon: 'BarChart3', path: '/reports/receivables', section: 'واحد مالی', order: 19, permission: 'reports.finance' },
  // Unit: drivers (21-30)
  { key: 'order-drivers', title: 'رانندگان سفارش‌ها', icon: 'Truck', path: '/order-drivers', section: 'واحد رانندگان', order: 21, permission: 'order-drivers.list' },
  { key: 'report-drivers', title: 'گزارش وضعیت رانندگان', icon: 'BarChart3', path: '/reports/drivers', section: 'واحد رانندگان', order: 28, permission: 'reports.drivers' },
  { key: 'report-vehicles', title: 'گزارش خودروها (پلاک)', icon: 'ClipboardList', path: '/reports/vehicles', section: 'واحد رانندگان', order: 29, permission: 'reports.drivers' },
  // Unit: weighbridge (31-40)
  { key: 'scale', title: 'باسکول', icon: 'Scale', path: '/scale', section: 'واحد باسکول', order: 31, permission: 'weighing.list' },
  { key: 'report-weighing-daily', title: 'گزارش توزین روزانه', icon: 'BarChart3', path: '/reports/weighing-daily', section: 'واحد باسکول', order: 38, permission: 'reports.weighing' },
  { key: 'report-weighing-products', title: 'گزارش توزین به تفکیک کالا', icon: 'PieChart', path: '/reports/weighing-products', section: 'واحد باسکول', order: 39, permission: 'reports.weighing' },
  // Management (41-45)
  { key: 'report-overview', title: 'نمای کلی واحدها', icon: 'PieChart', path: '/reports/overview', section: 'مدیریت', order: 41, permission: 'reports.management' },
  { key: 'report-open-orders', title: 'گزارش سفارش‌های در جریان', icon: 'ClipboardList', path: '/reports/open-orders', section: 'مدیریت', order: 42, permission: 'reports.management' },
  // Buyer panel (grouped like the staff sidebar)
  { key: 'portal-dashboard', title: 'داشبورد', icon: 'LayoutDashboard', path: '/portal/dashboard', section: 'نمای کلی', order: 90, permission: 'portal.access' },
  { key: 'portal-products', title: 'فروشگاه محصولات', icon: 'Store', path: '/portal/products', section: 'نمای کلی', order: 91, permission: 'portal.access' },
  { key: 'portal-new-order', title: 'ثبت سفارش جدید', icon: 'Plus', path: '/portal/orders/new', section: 'سفارش', order: 92, permission: 'portal.access' },
  { key: 'portal-orders', title: 'سفارش‌های من', icon: 'ShoppingCart', path: '/portal/orders', section: 'سفارش', order: 93, permission: 'portal.access' },
  { key: 'portal-order-reports', title: 'گزارش سفارش‌ها', icon: 'BarChart3', path: '/portal/order-reports', section: 'سفارش', order: 94, permission: 'portal.access' },
  { key: 'portal-account', title: 'حساب من', icon: 'Wallet', path: '/portal/account', section: 'امور مالی', order: 95, permission: 'portal.access' },
  { key: 'portal-payments', title: 'پرداختی‌ها', icon: 'Receipt', path: '/portal/payments', section: 'امور مالی', order: 96, permission: 'portal.access' },
  { key: 'portal-payment-reports', title: 'گزارش پرداخت‌ها', icon: 'BarChart3', path: '/portal/payment-reports', section: 'امور مالی', order: 97, permission: 'portal.access' },
  { key: 'portal-drivers', title: 'رانندگان من', icon: 'Truck', path: '/portal/drivers', section: 'حمل و نقل', order: 98, permission: 'portal.access' },
  { key: 'portal-driver-reports', title: 'گزارشات رانندگان', icon: 'BarChart3', path: '/portal/driver-reports', section: 'حمل و نقل', order: 99, permission: 'portal.access' },
  { key: 'users', title: 'مدیریت کاربران', icon: 'Users', path: '/users', section: 'مدیریت دسترسی', order: 50, permission: 'users.list' },
  { key: 'roles', title: 'مدیریت نقش‌ها', icon: 'ShieldCheck', path: '/roles', section: 'مدیریت دسترسی', order: 51, permission: 'roles.list' },
  { key: 'user-roles', title: 'اختصاص نقش به کاربران', icon: 'UserCog', path: '/user-roles', section: 'مدیریت دسترسی', order: 52, permission: 'users.assignRoles' },
  { key: 'role-permissions', title: 'مجوزهای نقش‌ها', icon: 'KeyRound', path: '/role-permissions', section: 'مدیریت دسترسی', order: 53, permission: 'permissions.list' },
  { key: 'sms-settings', title: 'تنظیمات پیامک', icon: 'Cog', path: '/sms/settings', section: 'سامانه پیامک', order: 60, permission: 'sms.settings.view' },
  { key: 'sms-send', title: 'ارسال پیامک', icon: 'MessageSquare', path: '/sms/send', section: 'سامانه پیامک', order: 61, permission: 'sms.send' },
  { key: 'sms-logs', title: 'گزارش پیامک‌های ارسالی', icon: 'ClipboardList', path: '/sms/logs', section: 'سامانه پیامک', order: 62, permission: 'sms.logs.list' },
  // Base info shared by every unit (products and product groups are readable by all unit roles).
  { key: 'products', title: 'کالاها', icon: 'Package', path: '/products', section: 'اطلاعات پایه', order: 70, permission: 'products.list' },
  { key: 'product-groups', title: 'گروه‌های کالا', icon: 'Layers', path: '/product-groups', section: 'اطلاعات پایه', order: 71, permission: 'product-groups.list' },
  // Geographic menus are hidden for now (routes/permissions stay). Uncomment and re-run `npm run db:seed` to show them again.
  // { key: 'countries', title: 'کشورها', icon: 'Globe', path: '/countries', section: 'اطلاعات پایه', order: 72, permission: 'countries.list' },
  // { key: 'provinces', title: 'استان‌ها', icon: 'Map', path: '/provinces', section: 'اطلاعات پایه', order: 73, permission: 'provinces.list' },
  // { key: 'cities', title: 'شهرها', icon: 'Building2', path: '/cities', section: 'اطلاعات پایه', order: 74, permission: 'cities.list' },
  { key: 'vehicle-types', title: 'انواع خودرو', icon: 'Car', path: '/vehicle-types', section: 'اطلاعات پایه', order: 75, permission: 'vehicle-types.list' },
  { key: 'settings', title: 'تنظیمات سیستم', icon: 'Settings', path: '/settings', section: 'سیستم', order: 80, permission: 'settings.update' },
  { key: 'audit-logs', title: 'گزارش عملیات (Audit Log)', icon: 'History', path: '/audit-logs', section: 'سیستم', order: 81, permission: 'audit.list' },
]

/** Single source of truth for access control: role permissions and sidebar visibility both use these keys. */
const PERMISSIONS = [
  { key: 'dashboard.view', method: 'GET', path: '/api/dashboard/stats', title: 'مشاهده آمار داشبورد', group: 'داشبورد' },

  { key: 'users.list', method: 'GET', path: '/api/users', title: 'لیست کاربران', group: 'کاربران' },
  { key: 'users.view', method: 'GET', path: '/api/users/:id', title: 'مشاهده کاربر', group: 'کاربران' },
  { key: 'users.create', method: 'POST', path: '/api/users', title: 'ایجاد کاربر', group: 'کاربران' },
  { key: 'users.update', method: 'PUT', path: '/api/users/:id', title: 'ویرایش کاربر', group: 'کاربران' },
  { key: 'users.delete', method: 'DELETE', path: '/api/users/:id', title: 'حذف کاربر', group: 'کاربران' },
  { key: 'users.assignRoles', method: 'PUT', path: '/api/users/:id/roles', title: 'اختصاص نقش به کاربر', group: 'کاربران' },
  { key: 'users.password', method: 'POST', path: '/api/users/:id/password', title: 'تغییر رمز عبور کاربر', group: 'کاربران' },

  { key: 'roles.list', method: 'GET', path: '/api/roles', title: 'لیست نقش‌ها', group: 'نقش‌ها' },
  { key: 'roles.create', method: 'POST', path: '/api/roles', title: 'ایجاد نقش', group: 'نقش‌ها' },
  { key: 'roles.update', method: 'PUT', path: '/api/roles/:id', title: 'ویرایش نقش', group: 'نقش‌ها' },
  { key: 'roles.delete', method: 'DELETE', path: '/api/roles/:id', title: 'حذف نقش', group: 'نقش‌ها' },
  { key: 'roles.assignPermissions', method: 'PUT', path: '/api/roles/:id/permissions', title: 'تعیین دسترسی‌های نقش', group: 'نقش‌ها' },

  { key: 'permissions.list', method: 'GET', path: '/api/permissions', title: 'لیست دسترسی‌ها', group: 'دسترسی‌ها' },

  { key: 'countries.list', method: 'GET', path: '/api/countries', title: 'لیست کشورها', group: 'اطلاعات پایه' },
  { key: 'countries.create', method: 'POST', path: '/api/countries', title: 'ایجاد کشور', group: 'اطلاعات پایه' },
  { key: 'countries.update', method: 'PUT', path: '/api/countries/:id', title: 'ویرایش کشور', group: 'اطلاعات پایه' },
  { key: 'countries.delete', method: 'DELETE', path: '/api/countries/:id', title: 'حذف کشور', group: 'اطلاعات پایه' },
  { key: 'provinces.list', method: 'GET', path: '/api/provinces', title: 'لیست استان‌ها', group: 'اطلاعات پایه' },
  { key: 'provinces.create', method: 'POST', path: '/api/provinces', title: 'ایجاد استان', group: 'اطلاعات پایه' },
  { key: 'provinces.update', method: 'PUT', path: '/api/provinces/:id', title: 'ویرایش استان', group: 'اطلاعات پایه' },
  { key: 'provinces.delete', method: 'DELETE', path: '/api/provinces/:id', title: 'حذف استان', group: 'اطلاعات پایه' },
  { key: 'cities.list', method: 'GET', path: '/api/cities', title: 'لیست شهرها', group: 'اطلاعات پایه' },
  { key: 'cities.create', method: 'POST', path: '/api/cities', title: 'ایجاد شهر', group: 'اطلاعات پایه' },
  { key: 'cities.update', method: 'PUT', path: '/api/cities/:id', title: 'ویرایش شهر', group: 'اطلاعات پایه' },
  { key: 'cities.delete', method: 'DELETE', path: '/api/cities/:id', title: 'حذف شهر', group: 'اطلاعات پایه' },
  { key: 'vehicle-types.list', method: 'GET', path: '/api/vehicle-types', title: 'لیست انواع خودرو', group: 'اطلاعات پایه' },
  { key: 'vehicle-types.create', method: 'POST', path: '/api/vehicle-types', title: 'ایجاد نوع خودرو', group: 'اطلاعات پایه' },
  { key: 'vehicle-types.update', method: 'PUT', path: '/api/vehicle-types/:id', title: 'ویرایش نوع خودرو', group: 'اطلاعات پایه' },
  { key: 'vehicle-types.delete', method: 'DELETE', path: '/api/vehicle-types/:id', title: 'حذف نوع خودرو', group: 'اطلاعات پایه' },

  { key: 'product-groups.list', method: 'GET', path: '/api/product-groups', title: 'لیست گروه‌های کالا', group: 'کالا و قیمت' },
  { key: 'product-groups.create', method: 'POST', path: '/api/product-groups', title: 'ایجاد گروه کالا', group: 'کالا و قیمت' },
  { key: 'product-groups.update', method: 'PUT', path: '/api/product-groups/:id', title: 'ویرایش گروه کالا', group: 'کالا و قیمت' },
  { key: 'product-groups.delete', method: 'DELETE', path: '/api/product-groups/:id', title: 'حذف گروه کالا', group: 'کالا و قیمت' },
  { key: 'products.list', method: 'GET', path: '/api/products', title: 'لیست کالاها', group: 'کالا و قیمت' },
  { key: 'products.create', method: 'POST', path: '/api/products', title: 'ایجاد کالا', group: 'کالا و قیمت' },
  { key: 'products.update', method: 'PUT', path: '/api/products/:id', title: 'ویرایش کالا', group: 'کالا و قیمت' },
  { key: 'products.delete', method: 'DELETE', path: '/api/products/:id', title: 'حذف کالا', group: 'کالا و قیمت' },
  { key: 'prices.list', method: 'GET', path: '/api/prices', title: 'مشاهده قیمت‌های روزانه', group: 'کالا و قیمت' },
  { key: 'prices.create', method: 'POST', path: '/api/prices/group', title: 'ثبت قیمت کالا و گروه کالا', group: 'کالا و قیمت' },

  { key: 'customers.list', method: 'GET', path: '/api/customers', title: 'لیست مشتریان', group: 'مشتریان' },
  { key: 'customers.create', method: 'POST', path: '/api/customers', title: 'ایجاد مشتری', group: 'مشتریان' },
  { key: 'customers.update', method: 'PUT', path: '/api/customers/:id', title: 'ویرایش مشتری', group: 'مشتریان' },
  { key: 'customers.delete', method: 'DELETE', path: '/api/customers/:id', title: 'حذف مشتری', group: 'مشتریان' },
  { key: 'customers.account', method: 'POST', path: '/api/customers/:id/account', title: 'ایجاد حساب کاربری برای مشتری', group: 'مشتریان' },
  { key: 'customers.ledger', method: 'GET', path: '/api/ledger/:customerId', title: 'مشاهده حساب بدهکاری/بستانکاری مشتری', group: 'مشتریان' },

  { key: 'orders.list', method: 'GET', path: '/api/orders', title: 'لیست سفارش‌ها', group: 'سفارش‌ها' },
  { key: 'orders.view', method: 'GET', path: '/api/orders/:id', title: 'مشاهده جزئیات سفارش', group: 'سفارش‌ها' },
  { key: 'orders.create', method: 'POST', path: '/api/orders', title: 'ثبت سفارش برای مشتری', group: 'سفارش‌ها' },
  { key: 'orders.update', method: 'PUT', path: '/api/orders/:id/items', title: 'اصلاح وزن تقریبی سفارش', group: 'سفارش‌ها' },
  { key: 'orders.cancel', method: 'POST', path: '/api/orders/:id/cancel', title: 'لغو سفارش', group: 'سفارش‌ها' },
  { key: 'orders.remittance', method: 'PUT', path: '/api/orders/:id/remittance', title: 'ویرایش شماره حواله', group: 'سفارش‌ها' },
  { key: 'orders.finalize', method: 'POST', path: '/api/orders/:id/finalize', title: 'تایید وزن و مبلغ نهایی', group: 'سفارش‌ها' },
  { key: 'orders.release', method: 'POST', path: '/api/orders/:id/release-exit', title: 'صدور مجوز خروج با مانده بدهی', group: 'سفارش‌ها' },
  { key: 'orders.complete', method: 'POST', path: '/api/orders/:id/complete', title: 'تکمیل سفارش (خروج بار)', group: 'سفارش‌ها' },

  { key: 'payments.list', method: 'GET', path: '/api/payments', title: 'لیست پرداخت‌ها', group: 'پرداخت‌ها' },
  { key: 'payments.create', method: 'POST', path: '/api/orders/:id/payments', title: 'ثبت پرداخت برای سفارش', group: 'پرداخت‌ها' },
  { key: 'payments.review', method: 'POST', path: '/api/payments/:id/approve', title: 'تایید یا رد پرداخت', group: 'پرداخت‌ها' },

  { key: 'order-drivers.list', method: 'GET', path: '/api/order-drivers', title: 'لیست رانندگان سفارش‌ها', group: 'رانندگان' },
  { key: 'order-drivers.create', method: 'POST', path: '/api/orders/:id/drivers', title: 'ثبت راننده برای سفارش', group: 'رانندگان' },
  { key: 'order-drivers.review', method: 'POST', path: '/api/order-drivers/:id/approve', title: 'تایید یا رد راننده', group: 'رانندگان' },

  { key: 'weighing.list', method: 'GET', path: '/api/scale', title: 'مشاهده صف باسکول', group: 'باسکول' },
  { key: 'weighing.record', method: 'POST', path: '/api/orders/:id/weighings', title: 'ثبت و اصلاح وزن دقیق کالا', group: 'باسکول' },

  { key: 'reports.view', method: 'GET', path: '/api/reports/summary', title: 'مشاهده گزارش‌های واحد فروش', group: 'گزارش‌ها' },
  { key: 'reports.finance', method: 'GET', path: '/api/reports/payments', title: 'مشاهده گزارش‌های واحد مالی', group: 'گزارش‌ها' },
  { key: 'reports.drivers', method: 'GET', path: '/api/reports/drivers', title: 'مشاهده گزارش‌های واحد رانندگان', group: 'گزارش‌ها' },
  { key: 'reports.weighing', method: 'GET', path: '/api/reports/weighing-daily', title: 'مشاهده گزارش‌های واحد باسکول', group: 'گزارش‌ها' },
  { key: 'reports.management', method: 'GET', path: '/api/reports/overview', title: 'مشاهده گزارش‌های مدیریتی', group: 'گزارش‌ها' },
  { key: 'sales.settings', method: 'PUT', path: '/api/sales-settings', title: 'تنظیمات فروش (مالیات، قالب پیامک و ...)', group: 'تنظیمات' },
  { key: 'portal.access', method: 'GET', path: '/api/portal/*', title: 'دسترسی به پنل خریدار', group: 'پنل خریدار' },

  { key: 'sms.settings.view', method: 'GET', path: '/api/sms/settings', title: 'مشاهده تنظیمات پیامک', group: 'سامانه پیامک' },
  { key: 'sms.settings.update', method: 'PUT', path: '/api/sms/settings', title: 'ویرایش تنظیمات پیامک', group: 'سامانه پیامک' },
  { key: 'sms.send', method: 'POST', path: '/api/sms/send', title: 'ارسال پیامک', group: 'سامانه پیامک' },
  { key: 'sms.logs.list', method: 'GET', path: '/api/sms/logs', title: 'گزارش پیامک‌های ارسالی', group: 'سامانه پیامک' },

  { key: 'audit.list', method: 'GET', path: '/api/audit-logs', title: 'مشاهده گزارش عملیات', group: 'گزارش‌ها' },

  { key: 'settings.update', method: 'PUT', path: '/api/settings', title: 'ویرایش تنظیمات سیستم', group: 'تنظیمات' },
  { key: 'files.upload', method: 'POST', path: '/api/upload', title: 'بارگذاری فایل', group: 'تنظیمات' },
]

/** Permissions granted to the default "user" role the first time it is created. */
const USER_ROLE_PERMISSIONS = ['dashboard.view']

/** Everything except user / role administration and the buyer panel: what management may do on behalf of every unit. */
const OPERATIONAL_KEYS = PERMISSIONS.map((p) => p.key).filter(
  (key) => !/^(users|roles|permissions)\./.test(key) && key !== 'portal.access',
)

const SALES_ROLES: { name: string; title: string; description: string; permissions: string[] | 'ALL_OPERATIONAL' }[] = [
  {
    name: 'sales',
    title: 'واحد فروش',
    description: 'قیمت‌گذاری روزانه، مشتریان و ثبت سفارش برای مشتری',
    permissions: [
      'dashboard.view', 'prices.list', 'prices.create', 'products.list', 'product-groups.list',
      'customers.list', 'customers.create', 'customers.update', 'customers.account', 'customers.ledger',
      'orders.list', 'orders.view', 'orders.create', 'orders.update', 'orders.cancel',
      'payments.list', 'payments.create', 'order-drivers.list', 'reports.view', 'files.upload',
    ],
  },
  {
    name: 'finance',
    title: 'واحد مالی',
    description: 'تایید پرداخت‌ها، صدور حواله، تسویه، مجوز خروج و همه کارهای واحد باسکول',
    permissions: [
      'dashboard.view', 'prices.list', 'products.list', 'product-groups.list', 'customers.list', 'customers.ledger',
      'orders.list', 'orders.view', 'orders.update', 'orders.cancel', 'orders.remittance',
      'orders.finalize', 'orders.release', 'orders.complete',
      'payments.list', 'payments.create', 'payments.review', 'order-drivers.list', 'weighing.list', 'weighing.record', 'reports.finance', 'reports.weighing', 'files.upload',
    ],
  },
  {
    name: 'drivers-unit',
    title: 'واحد رانندگان',
    description: 'بررسی و تایید رانندگان معرفی‌شده برای حواله‌ها',
    permissions: ['dashboard.view', 'products.list', 'product-groups.list', 'orders.list', 'orders.view', 'order-drivers.list', 'order-drivers.create', 'order-drivers.review', 'reports.drivers'],
  },
  {
    name: 'weighbridge',
    title: 'واحد باسکول',
    description: 'ثبت وزن دقیق کالاها و قبض باسکول',
    permissions: [
      'dashboard.view', 'products.list', 'product-groups.list', 'orders.list', 'orders.view', 'order-drivers.list', 'weighing.list', 'weighing.record',
      'orders.complete', 'reports.weighing', 'files.upload',
    ],
  },
  {
    name: 'management',
    title: 'مدیریت فروش',
    description: 'دسترسی به همه عملیات واحدها (به‌جز مدیریت کاربران و نقش‌ها)',
    permissions: 'ALL_OPERATIONAL',
  },
  {
    name: 'customer',
    title: 'خریدار',
    description: 'حساب مشتریان در پنل خریدار؛ کمترین سطح دسترسی',
    permissions: ['portal.access', 'files.upload'],
  },
]

/** Creates Iran with its provinces and cities once; later edits and deletions by admins are preserved. */
async function seedBaseInfo() {
  if (await prisma.country.findUnique({ where: { code: IRAN.code } })) {
    console.log('ℹ Base info (Iran) already exists, skipped.')
    return
  }
  const country = await prisma.country.create({ data: IRAN })
  let cityCount = 0
  for (const [provinceName, cities] of Object.entries(IRAN_PROVINCES)) {
    const unique = [...new Set(cities)]
    await prisma.province.create({
      data: {
        name: provinceName,
        countryId: country.id,
        cities: { create: unique.map((name) => ({ name })) },
      },
    })
    cityCount += unique.length
  }
  console.log(`✔ Base info created  →  1 country, ${Object.keys(IRAN_PROVINCES).length} provinces, ${cityCount} cities`)
}

const VEHICLE_TYPES = [
  { name: 'تریلی', isDefault: true },
  { name: 'ده‌چرخ', isDefault: false },
  { name: 'کامیون', isDefault: false },
  { name: 'کامیونت', isDefault: false },
  { name: 'وانت', isDefault: false },
]

/** Creates the default vehicle types once; later edits by admins are preserved. */
async function seedVehicleTypes() {
  if ((await prisma.vehicleType.count()) > 0) {
    console.log('ℹ Vehicle types already exist, skipped.')
    return
  }
  await prisma.vehicleType.createMany({ data: VEHICLE_TYPES })
  console.log(`✔ Vehicle types created  →  ${VEHICLE_TYPES.length} types (default: تریلی)`)
}

async function main() {
  for (const permission of PERMISSIONS) {
    await prisma.permission.upsert({ where: { key: permission.key }, update: permission, create: permission })
  }
  // Permissions and menus are defined in code: remove the ones that no longer exist.
  const stalePermissions = await prisma.permission.deleteMany({ where: { key: { notIn: PERMISSIONS.map((p) => p.key) } } })
  if (stalePermissions.count) console.log(`ℹ Removed ${stalePermissions.count} obsolete permission(s)`)
  const permissionIds = new Map((await prisma.permission.findMany({ select: { id: true, key: true } })).map((p) => [p.key, p.id]))

  for (const { permission, ...menu } of MENUS) {
    const permissionId = permissionIds.get(permission)
    if (!permissionId) throw new Error(`Menu "${menu.key}" references unknown permission "${permission}"`)
    await prisma.menu.upsert({
      where: { key: menu.key },
      update: { ...menu, permissionId },
      create: { ...menu, permissionId },
    })
  }

  const staleMenus = await prisma.menu.deleteMany({ where: { key: { notIn: MENUS.map((m) => m.key) } } })
  if (staleMenus.count) console.log(`ℹ Removed ${staleMenus.count} obsolete menu(s)`)

  const adminRole = await prisma.role.upsert({
    where: { name: 'admin' },
    update: { isSystem: true, isSuperAdmin: true },
    create: {
      name: 'admin',
      title: 'مدیر',
      description: 'دسترسی کامل به تمام بخش‌های سیستم',
      isSystem: true,
      isSuperAdmin: true,
    },
  })

  let userRole = await prisma.role.findUnique({ where: { name: 'user' } })
  if (!userRole) {
    userRole = await prisma.role.create({
      data: {
        name: 'user',
        title: 'کاربر',
        description: 'نقش پیش‌فرض کاربران عادی',
        isSystem: true,
        permissions: {
          create: USER_ROLE_PERMISSIONS.map((key) => ({ permissionId: permissionIds.get(key)! })),
        },
      },
    })
  }

  // Business roles are created once; afterwards admins can adjust their permissions from the UI.
  // `npm run db:reset-sales-roles` (--reset-roles) overwrites the permissions of these roles with the defaults below.
  const resetRoles = process.argv.includes('--reset-roles')
  for (const role of SALES_ROLES) {
    const keys = role.permissions === 'ALL_OPERATIONAL' ? OPERATIONAL_KEYS : role.permissions
    for (const key of keys) if (!permissionIds.has(key)) throw new Error(`Role "${role.name}" references unknown permission "${key}"`)
    const existing = await prisma.role.findUnique({ where: { name: role.name } })
    if (existing) {
      if (!resetRoles) continue
      await prisma.$transaction([
        prisma.rolePermission.deleteMany({ where: { roleId: existing.id } }),
        prisma.rolePermission.createMany({ data: keys.map((key) => ({ roleId: existing.id, permissionId: permissionIds.get(key)! })) }),
      ])
      console.log(`✔ Role reset  →  ${role.title} (${keys.length} permissions)`)
      continue
    }
    await prisma.role.create({
      data: {
        name: role.name,
        title: role.title,
        description: role.description,
        isSystem: true,
        permissions: { create: keys.map((key) => ({ permissionId: permissionIds.get(key)! })) },
      },
    })
    console.log(`✔ Role created  →  ${role.title} (${keys.length} permissions)`)
  }

  const username = process.env.SEED_ADMIN_USERNAME ?? 'admin'
  const password = process.env.SEED_ADMIN_PASSWORD ?? 'Admin@123'
  const email = (process.env.SEED_ADMIN_EMAIL ?? 'admin@example.com').toLowerCase()

  const existingAdmin = await prisma.user.findUnique({ where: { username } })
  if (!existingAdmin) {
    await prisma.user.create({
      data: {
        username,
        email,
        fullName: 'مدیر سیستم',
        passwordHash: await bcrypt.hash(password, 12),
        roles: { create: [{ roleId: adminRole.id }] },
      },
    })
    console.log(`✔ Default admin created  →  username: ${username}  password: ${password}`)
  } else {
    console.log('ℹ Admin user already exists, skipped.')
  }

  const defaults: Record<string, string> = {
    projectName: 'پنل مدیریت',
    pageTitle: 'پنل مدیریت | سامانه جامع',
    logoFileId: '',
    'sms.enabled': 'true',
    'sms.provider': 'log',
    'sms.senderNumber': '',
    'sms.username': '',
    'sms.apiKey': '',
  }
  for (const [key, value] of Object.entries(defaults)) {
    await prisma.setting.upsert({ where: { key }, update: {}, create: { key, value } })
  }

  await seedBaseInfo()
  await seedVehicleTypes()

  console.log('✔ Seed completed')
}

main()
  .catch((error) => {
    console.error(error)
    process.exit(1)
  })
  .finally(() => prisma.$disconnect())
