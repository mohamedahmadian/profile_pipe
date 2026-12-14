# Admin panel – instructions for AI agents

Persian (RTL) admin panel. `backend/` = NestJS + Prisma + PostgreSQL, `frontend/` = React + Vite + Tailwind v4 + react-hook-form + zod + TanStack Query.
**All user-facing text is Persian.** Code, identifiers and comments are English.

## Work like this (saves time and tokens)
- **Copy the reference feature instead of exploring.** "Countries" is the reference CRUD:
  `backend/src/base-info/countries.{controller,service}.ts` + `dto/base-info.dto.ts`, `frontend/src/pages/base/CountriesPage.tsx`.
  For a form with a dropdown use `ProvincesPage.tsx`; with an external filter use `CitiesPage.tsx`.
- Do not read `node_modules`, `dist`, `prisma/migrations`, lock files, or `README.md` (it only repeats this file).
- Do not add libraries, new colors, inline `style=`, or new UI primitives. Reuse `frontend/src/components/ui/*` and the tokens in `index.css`.
- Verify with `cd frontend && npx tsc --noEmit` and `cd backend && npx tsc --noEmit -p tsconfig.json` before finishing.

## Checklist: new CRUD feature (e.g. "branches" / «شعبه‌ها»)
Backend
1. `prisma/schema.prisma` model (+ `npx prisma migrate dev --name <x>`).
2. `prisma/seed.ts`: add `PERMISSIONS` (`<key>.list|create|update|delete`, `group` = Persian group) and a `MENUS` entry
   (`section` = sidebar group, `order` = position; a group sorts by its smallest `order`: dashboard 1, access 10-19, sms 20-29, base info 30-39, system 40-49). Then `npm run db:seed`.
3. `src/<module>/`: `*.module.ts` (register in `app.module.ts`), `*.controller.ts` (every method has exactly one of `@RequirePermissions`/`@RequireAnyPermission`/`@Authenticated`/`@Public`),
   `*.service.ts` (paged `list` with `parsePageQuery`/`resolveOrderBy`/`toPaged`, `audit({summary})` on writes, `ApiException` with Persian message), `dto/*.dto.ts`, mapper.
4. `src/audit/audit.constants.ts`: Persian titles for `<key>.create|update|delete`.

Frontend
5. `src/types/index.ts`: record type. `src/api/services.ts`: `createCrudApi<Record, Payload>('/path')` (+ `list` if pickers need all rows).
6. `src/hooks/queries.ts`: add to `queryKeys`.
7. `src/pages/<area>/XPage.tsx`: `columns` + zod `schema` + `<CrudPage>` with `<CrudFormModal>` (see Countries, ~90 lines).
8. `src/App.tsx`: lazy import + `<Route path=... element={guarded('<key>.list', <XPage />)} />`. New sidebar icon name goes into `src/lib/icons.ts`.

## Validation rules live in two mirrored places
- Backend: `backend/src/common/validation/decorators.ts` (class-validator, Persian messages).
- Frontend: `frontend/src/lib/validation.ts` (zod). Never re-type a rule inside a page; import it. Change both together.
- Password policy: min 6 characters, nothing else.

## UI rules (mandatory for every new or changed screen)
- **Dates are always Jalali.** Use `ui/JalaliDatePicker` (or `JalaliDateField` with react-hook-form). Never `<input type="date">`, never a Gregorian picker. The value is an ISO day string (`YYYY-MM-DD`); convert with `lib/jalali.ts` (`startOfIsoDay` / `endOfIsoDay` for range filters, `formatJalaliIsoDay` to show). Table dates: `<DateTimeCell>` / `lib/date.ts`.
- **Numeric boxes use `ui/MoneyInput.tsx`:** `NumberInput` / `NumberField` (`decimals`, `unit`) and `MoneyInput` / `MoneyField` for rial. They show Persian digits with thousand separators, keep the plain number text as the value, and print the number in words under the box in small text (`lib/numberWords.ts`, e.g. 1400 -> «هزار و چهارصد»). Never `type="number"` or a hand-made digit input for amounts, weights or quantities. Phone numbers, national ids, codes and plates stay plain `Input`.
- **Table filters go into the filter panel, not the toolbar.** `DataTable` takes `filters` (fields as siblings), `activeFilterCount`, `onClearFilters`; `CrudPage` takes `filterPanel`, `activeFilterCount`, `onClearFilters`. The "فیلتر" button toggles the panel. `toolbar` is only for small always-visible controls. The export button lives at the bottom-left of the table (already done inside `DataTable`).

## Pointers
- Auth/permissions: `AccessGuard` denies by default; `can('<key>')` / `<Can permission>` on the frontend.
- Lists are server-paged: standard query `page,pageSize,search,sortBy,sortDir`; response `{items,page,pageSize,total,totalPages}`.
- Menus come from the DB (`Menu` table) – editing `seed.ts` + `npm run db:seed` is the only way to change the sidebar.
- More detailed, file-scoped rules: `.cursor/rules/frontend.mdc`, `.cursor/rules/backend.mdc`.
