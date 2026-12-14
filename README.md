# پنل مدیریت (Admin Panel)

دو پروژه مجزا:

| پوشه | تکنولوژی | پورت پیش‌فرض |
|---|---|---|
| `backend/` | NestJS + TypeScript + Prisma + PostgreSQL (اعتبارسنجی با class-validator) | 4000 |
| `frontend/` | React + Vite + TypeScript + Tailwind CSS | 5173 |

## راه‌اندازی

### ۱) بک‌اند

```bash
cd backend
npm install
```

فایل `backend/.env` را باز کنید و `DATABASE_URL` را با اطلاعات PostgreSQL خودتان تنظیم کنید:

```
DATABASE_URL="postgresql://postgres:رمز_شما@localhost:5432/admin_panel?schema=public"
```

سپس جدول‌ها و داده‌های اولیه را بسازید و سرور را اجرا کنید:

```bash
npm run db:setup     # prisma migrate dev + seed
npm run start:dev    # http://localhost:4000/api (حالت توسعه با watch)
```

کاربر پیش‌فرض (قابل تغییر در `.env` با `SEED_ADMIN_*`):

- نام کاربری: `admin`
- رمز عبور: `Admin@123`

### ۲) فرانت‌اند

```bash
cd frontend
npm install
npm run dev          # http://localhost:5173
```

آدرس API در `frontend/.env` با `VITE_API_URL` تنظیم می‌شود (پیش‌فرض: `http://localhost:4000/api`).

## کنترل دسترسی

- **نقش‌ها:** `admin` (مدیر) و `user` (کاربر) به‌صورت پیش‌فرض ساخته می‌شوند و قابل حذف نیستند.
- **دسترسی (Permission):** تنها منبع حقیقت کنترل دسترسی جدول `Permission` است (کلیدهایی مثل `users.create`) و نقش‌ها از طریق `RolePermission` به آن‌ها وصل می‌شوند.
- **منوها:** هر منوی سایدبار (`Menu`) به یک Permission وصل است و فقط برای کاربری که آن دسترسی را دارد نمایش داده می‌شود.
- **بک‌اند:** هر متد کنترلر باید دقیقاً یکی از این‌ها را داشته باشد؛ `AccessGuard` سراسری (`backend/src/auth/access.guard.ts`) در غیر این صورت `403` می‌دهد (Deny by default) و هنگام اجرای برنامه هم خطا می‌دهد:
  - `@RequirePermissions('a', 'b')` ← داشتن همه دسترسی‌ها (AND)
  - `@RequireAnyPermission('a', 'b')` ← داشتن حداقل یکی (OR)
  - `@Authenticated()` ← فقط ورود به سیستم (مثل پروفایل)
  - `@Public()` ← بدون نیاز به ورود
- نقش‌هایی که `isSuperAdmin` دارند (پیش‌فرض: `admin`) همیشه به همه دسترسی‌ها و منوها (از جمله موارد جدید) دسترسی دارند.
- کاربر با چند نقش، مجموع دسترسی نقش‌هایش را دارد.

### افزودن یک بخش جدید

1. در `backend/prisma/seed.ts` دسترسی‌های جدید (`PERMISSIONS`) و منوی مربوطه (`MENUS`، با فیلد `permission`) را اضافه کنید و `npm run db:seed` را اجرا کنید.
2. یک ماژول Nest (controller + service + DTOها) بسازید، در `AppModule` ثبتش کنید و متدها را با `@RequirePermissions('کلید.دسترسی')` علامت بزنید. اعتبارسنجی ورودی با کلاس‌های DTO و `class-validator` انجام می‌شود (پیام‌های فارسی در خود دکوراتورها).
3. در `frontend/src/App.tsx` مسیر صفحه را با `guarded('کلید.دسترسی', <Page />)` اضافه کنید (برای دکمه‌ها و بخش‌های داخل صفحه از `<Can permission="کلید.دسترسی">` یا `can()` در `useAuth` استفاده کنید). دسترسی‌های هر نقش از صفحه «مجوزهای نقش‌ها» تنظیم می‌شود.
4. اگر آیکن جدید لازم است، آن را در `frontend/src/lib/icons.ts` ثبت کنید.

> برای صفحه‌های CRUD در فرانت‌اند از `CrudPage` و `CrudFormModal` (پوشه `components/crud`)، `createCrudApi` (`api/crud.ts`) و قانون‌های مشترک `lib/validation.ts` استفاده کنید؛ نمونه: `pages/base/CountriesPage.tsx`. چک‌لیست کامل و قواعد پروژه در `AGENTS.md` و `.cursor/rules/` است.

## گزارش عملیات (Audit Log)

- هر درخواست تغییردهنده (POST/PUT/PATCH/DELETE) کاربر واردشده (توسط `AuditInterceptor`) و همچنین هر درخواست ردشده با `403` (توسط `AccessGuard`) در جدول `AuditLog` ثبت می‌شود؛ شامل کاربر، عملیات، متد و مسیر، کد وضعیت، IP، مرورگر و بدنه درخواست.
- ورود موفق، ورود ناموفق (با نام کاربری تلاش‌شده) و خروج هم ثبت می‌شوند.
- فیلدهای حساس (`password`، `token`، `secret` و ...) قبل از ذخیره پوشانده می‌شوند.
- متدهای کنترلر می‌توانند با پارامتر `@AuditContext() audit` و فراخوانی `audit({ summary, entityId, details })` توضیح دقیق‌تری اضافه کنند. عنوان فارسی عملیات‌ها در `backend/src/audit/audit.constants.ts` (`ACTION_TITLES`) تعریف می‌شود.
- مشاهده: منوی «گزارش عملیات» (مجوز `audit.list`). ثبت لاگ هیچ‌گاه باعث شکست درخواست اصلی نمی‌شود.
- برای دیتابیس موجود: سرور بک‌اند را متوقف کنید، سپس `npx prisma generate`، `npm run db:setup` (اعمال مایگریشن) و `npm run db:seed` را اجرا کنید.

## اطلاعات پایه

- بخش «اطلاعات پایه» شامل سه منوی **کشورها**، **استان‌ها** و **شهرها** است (CRUD کامل، جستجو، خروجی و چاپ).
- `npm run db:seed` در اولین اجرا کشور **ایران**، **۳۱ استان** و شهرهای اصلی هر استان (مراکز شهرستان‌ها و شهرهای مهم) را می‌سازد. داده‌ها در `backend/prisma/iran-data.ts` هستند و در اجراهای بعدی seed، تغییرات و حذف‌های شما بازنویسی نمی‌شود.
- حذف کشور دارای استان یا استان دارای شهر مجاز نیست (خطای ۴۰۹).
- مجوزها: `countries.*`، `provinces.*`، `cities.*` (list / create / update / delete). نقش admin به‌صورت خودکار همه را دارد.

## سامانه پیامک

- سه منوی **تنظیمات پیامک**، **ارسال پیامک** و **گزارش پیامک‌های ارسالی** زیر سرفصل «سامانه پیامک» اضافه شده‌اند.
- **ارسال واقعی هنوز پیاده‌سازی نشده است.** در حال حاضر تنها سرویس‌دهنده `log` وجود دارد؛ هر درخواست ارسال فقط در جدول `SmsLog` با وضعیت `LOGGED` ثبت می‌شود و در ترمینال بک‌اند چاپ می‌گردد.
- از هر نقطه‌ی بک‌اند (با تزریق `SmsService` از `SmsModule`) فقط متد `send({ to, message, source, user })` را فراخوانی کنید؛ این متد هیچ‌وقت خطا پرتاب نمی‌کند و همیشه یک رکورد گزارش می‌سازد.
- برای اتصال به یک پنل واقعی: کلاسی که `SmsProvider` را پیاده می‌کند بنویسید (`backend/src/sms/sms.providers.ts`)، در `createSmsProvider()` و `SMS_PROVIDERS` (`sms.constants.ts`) ثبتش کنید و در صورت موفقیت `{ status: 'SENT', messageId }` و در صورت خطا `{ status: 'FAILED', error }` برگردانید. بقیه‌ی برنامه تغییری نمی‌کند.
- تنظیمات (فعال/غیرفعال، سرویس‌دهنده، شماره فرستنده، نام کاربری و کلید API) در جدول `Setting` با پیشوند `sms.` ذخیره می‌شود. کلید API هرگز به مرورگر برگردانده نمی‌شود و در Audit Log هم پوشانده می‌شود.
- شماره‌ها نرمال‌سازی می‌شوند (`+98912...`، `98912...`، `912...` و ارقام فارسی → `0912...`). حداکثر ۲۰۰ گیرنده در هر ارسال.
- مجوزها: `sms.settings.view`، `sms.settings.update`، `sms.send`، `sms.logs.list`.

## صفحه‌بندی سمت سرور

تمام جدول‌ها (کاربران، نقش‌ها، اختصاص نقش، کشورها، استان‌ها، شهرها، Audit Log و گزارش پیامک) صفحه‌بندی، مرتب‌سازی و جستجو را در **سمت سرور** انجام می‌دهند و در هر لحظه فقط یک صفحه از داده دریافت می‌شود.

- پارامترهای استاندارد لیست‌ها: `page` (از ۱)، `pageSize` (حداکثر ۵۰۰۰)، `search`، `sortBy`، `sortDir` (`asc` یا `desc`) و فیلترهای اختصاصی هر لیست (مثل `status`، `from`، `provinceId`، `roleId`).
- پاسخ: `{ items, page, pageSize, total, totalPages }` داخل `data`.
- لیست‌های کوچکی که برای انتخاب‌گرها (Select) لازم‌اند (`/api/roles`، `/api/countries`، `/api/provinces`) بدون پارامتر `page` همچنان آرایه کامل برمی‌گردانند.
- جستجو روی چند ستون با `contains` (بدون حساسیت به حروف) انجام می‌شود و مرتب‌سازی فقط روی ستون‌های مجاز هر سرویس (`resolveOrderBy` در `backend/src/common/paging.ts`) پذیرفته می‌شود.
- خروجی اکسل، PDF و چاپ همه نتایج فیلترشده را (حداکثر ۵۰۰۰ ردیف) از سرور می‌گیرند، نه فقط صفحه جاری را.
- در فرانت‌اند: `usePagedTable({ queryKey, fetcher, filters })` را صدا بزنید و نتیجه `server` را به `<DataTable server={server} />` بدهید.
- برای افزودن جدول جدید، `parsePageQuery`، `resolveOrderBy` و `toPaged` را در سرویس بک‌اند استفاده کنید.

## ذخیره‌سازی فایل

فایل‌ها از طریق رابط `StorageProvider` (`backend/src/storage/storage.provider.ts`) ذخیره می‌شوند. در این نسخه `LocalStorageProvider` فایل‌ها را در `backend/uploads` می‌گذارد. برای استفاده از فایل‌سرور (S3، FTP و ...) کافی است یک Provider جدید بنویسید و در سازنده `StorageService` با `STORAGE_DRIVER` انتخاب کنید.

## ساخت نسخه نهایی

```bash
cd backend  && npm run build && npm start   # خروجی در dist/
cd frontend && npm run build   # خروجی در dist/
```

> پیش از انتشار: مقدارهای `JWT_ACCESS_SECRET` و `JWT_REFRESH_SECRET` را در `.env` تغییر دهید و رمز ادمین پیش‌فرض را عوض کنید.
