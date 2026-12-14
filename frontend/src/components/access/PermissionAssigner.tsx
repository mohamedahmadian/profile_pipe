import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { motion } from 'framer-motion'
import { Check, Info, Save, Search, ShieldCheck, Undo2 } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { EmptyState, Skeleton } from '@/components/ui/Feedback'
import { Checkbox } from '@/components/ui/Field'
import { cn } from '@/lib/utils'
import type { RoleRecord } from '@/types'

export interface AssignableItem {
  id: string
  title: string
  group: string
  /** Extra info rendered next to the title (method badge, path, ...). */
  meta?: ReactNode
  icon?: ReactNode
}

interface Props {
  roles: RoleRecord[] | undefined
  items: AssignableItem[] | undefined
  loading: boolean
  /** Returns the ids currently assigned to the given role. */
  assignedIds: (role: RoleRecord) => string[]
  onSave: (role: RoleRecord, ids: string[]) => Promise<unknown>
  saving: boolean
  canSave: boolean
  itemsLabel: string
}

export function PermissionAssigner({ roles, items, loading, assignedIds, onSave, saving, canSave, itemsLabel }: Props) {
  const [roleId, setRoleId] = useState<string | null>(null)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [filter, setFilter] = useState('')

  const role = roles?.find((r) => r.id === roleId) ?? null
  const isAdmin = role?.isSuperAdmin ?? false

  // Select the first role once loaded.
  useEffect(() => {
    if (!roleId && roles?.length) setRoleId(roles[0].id)
  }, [roles, roleId])

  // Reset local selection when the role (or its saved assignment) changes.
  const savedIds = useMemo(() => (role ? assignedIds(role) : []), [role, assignedIds])
  const savedKey = savedIds.join('|')
  useEffect(() => {
    setSelected(new Set(isAdmin ? (items?.map((i) => i.id) ?? []) : savedIds))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [role?.id, savedKey, isAdmin, items?.length])

  const groups = useMemo(() => {
    const term = filter.trim().toLowerCase()
    const map = new Map<string, AssignableItem[]>()
    for (const item of items ?? []) {
      if (term && !item.title.toLowerCase().includes(term) && !item.group.toLowerCase().includes(term)) continue
      map.set(item.group, [...(map.get(item.group) ?? []), item])
    }
    return [...map.entries()]
  }, [items, filter])

  const dirty = useMemo(() => {
    if (isAdmin) return false
    if (selected.size !== savedIds.length) return true
    return savedIds.some((id) => !selected.has(id))
  }, [selected, savedIds, isAdmin])

  const toggle = (id: string, checked: boolean) =>
    setSelected((prev) => {
      const next = new Set(prev)
      if (checked) next.add(id)
      else next.delete(id)
      return next
    })

  const toggleGroup = (groupItems: AssignableItem[], checked: boolean) =>
    setSelected((prev) => {
      const next = new Set(prev)
      for (const item of groupItems) {
        if (checked) next.add(item.id)
        else next.delete(item.id)
      }
      return next
    })

  if (loading) {
    return (
      <div className="grid gap-6 lg:grid-cols-[18rem_1fr]">
        <Skeleton className="h-64 rounded-2xl" />
        <Skeleton className="h-96 rounded-2xl" />
      </div>
    )
  }

  if (!roles || roles.length === 0) {
    return (
      <Card>
        <EmptyState icon={ShieldCheck} title="نقشی تعریف نشده است" description="ابتدا از بخش مدیریت نقش‌ها یک نقش ایجاد کنید." />
      </Card>
    )
  }

  const total = items?.length ?? 0

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[18rem_1fr]">
      {/* Role picker */}
      <Card className="p-3 lg:sticky lg:top-20">
        <p className="px-2 pb-2 pt-1 text-xs font-bold text-muted">انتخاب نقش</p>

        {/* Mobile: select */}
        <select
          value={roleId ?? ''}
          onChange={(e) => setRoleId(e.target.value)}
          aria-label="انتخاب نقش"
          className="h-11 w-full rounded-xl border border-line bg-surface px-3 text-sm text-fg focus:border-primary focus:outline-none focus:ring-4 focus:ring-primary/15 lg:hidden"
        >
          {roles.map((r) => (
            <option key={r.id} value={r.id}>
              {r.title}
            </option>
          ))}
        </select>

        {/* Desktop: list */}
        <ul className="hidden space-y-1 lg:block" role="listbox" aria-label="نقش‌ها">
          {roles.map((r) => {
            const active = r.id === roleId
            return (
              <li key={r.id}>
                <button
                  type="button"
                  role="option"
                  aria-selected={active}
                  onClick={() => setRoleId(r.id)}
                  className={cn(
                    'relative flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-start transition',
                    active ? 'bg-primary-soft text-primary' : 'text-fg hover:bg-surface-2',
                  )}
                >
                  {active && <motion.span layoutId="role-active" className="bg-brand-gradient absolute inset-y-2 -start-0.5 w-1 rounded-e-full" aria-hidden />}
                  <span className={cn('flex size-8 items-center justify-center rounded-lg', active ? 'bg-brand-gradient text-white' : 'bg-surface-2 text-muted')}>
                    <ShieldCheck className="size-4" aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13.5px] font-bold">{r.title}</span>
                    <span dir="ltr" className="block truncate text-start text-[11px] text-muted">
                      {r.name}
                    </span>
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      </Card>

      {/* Permission list */}
      <Card className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-line p-4 sm:flex-row sm:items-center">
          <div className="min-w-0 flex-1">
            <h2 className="text-[15px] font-bold text-fg">
              {itemsLabel} نقش «{role?.title}»
            </h2>
            <p className="text-xs text-muted">
              {isAdmin ? 'دسترسی کامل' : `${selected.size.toLocaleString('fa-IR')} از ${total.toLocaleString('fa-IR')} مورد انتخاب شده`}
            </p>
          </div>
          <div className="relative sm:w-60">
            <Search className="pointer-events-none absolute inset-y-0 start-3 my-auto size-4 text-muted" aria-hidden />
            <input
              type="search"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder="جستجو..."
              aria-label="جستجو در موارد"
              className="h-10 w-full rounded-xl border border-line bg-surface-2 ps-9 pe-3 text-sm text-fg focus:border-primary focus:bg-surface focus:outline-none focus:ring-4 focus:ring-primary/15 [&::-webkit-search-cancel-button]:hidden"
            />
          </div>
        </div>

        {isAdmin && (
          <div className="m-4 flex items-start gap-3 rounded-xl bg-info-soft p-3.5 text-[13px] text-info-fg" role="note">
            <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
            نقش مدیر همیشه به تمام موارد، از جمله موارد جدید، دسترسی دارد و قابل تغییر نیست.
          </div>
        )}

        <div className="max-h-[60vh] space-y-5 overflow-y-auto p-4">
          {groups.length === 0 ? (
            <EmptyState title="موردی یافت نشد" description="عبارت جستجو را تغییر دهید." className="py-8" />
          ) : (
            groups.map(([group, groupItems], gi) => {
              const checkedCount = groupItems.filter((i) => selected.has(i.id)).length
              const all = checkedCount === groupItems.length
              return (
                <motion.section
                  key={group}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: Math.min(gi, 6) * 0.04 }}
                  aria-label={group}
                >
                  <div className="mb-2 flex items-center justify-between gap-3">
                    <h3 className="text-[13px] font-bold text-fg">
                      {group}
                      <span className="ms-2 text-xs font-normal text-muted">
                        ({checkedCount.toLocaleString('fa-IR')}/{groupItems.length.toLocaleString('fa-IR')})
                      </span>
                    </h3>
                    {!isAdmin && canSave && (
                      <button
                        type="button"
                        onClick={() => toggleGroup(groupItems, !all)}
                        className="rounded-lg px-2 py-1 text-xs font-medium text-primary transition hover:bg-primary-soft"
                      >
                        {all ? 'برداشتن همه' : 'انتخاب همه'}
                      </button>
                    )}
                  </div>
                  <ul className="grid gap-2 sm:grid-cols-2">
                    {groupItems.map((item) => {
                      const checked = selected.has(item.id)
                      return (
                        <li
                          key={item.id}
                          className={cn(
                            'rounded-xl border p-3 transition',
                            checked ? 'border-primary/40 bg-primary-soft/50' : 'border-line bg-surface-2/50 hover:border-primary/30',
                          )}
                        >
                          <Checkbox
                            label={
                              <span className="flex flex-wrap items-center gap-2">
                                {item.icon}
                                <span className="font-medium">{item.title}</span>
                                {item.meta}
                              </span>
                            }
                            checked={checked}
                            disabled={isAdmin || !canSave}
                            onChange={(e) => toggle(item.id, e.target.checked)}
                          />
                        </li>
                      )
                    })}
                  </ul>
                </motion.section>
              )
            })
          )}
        </div>

        {canSave && !isAdmin && (
          <div className="flex flex-col-reverse gap-2 border-t border-line bg-surface-2 p-4 sm:flex-row sm:items-center sm:justify-between">
            <p className={cn('flex items-center gap-1.5 text-xs', dirty ? 'text-warning-fg' : 'text-success-fg')} aria-live="polite">
              {dirty ? 'تغییرات ذخیره نشده‌اند' : (
                <>
                  <Check className="size-3.5" aria-hidden /> همه تغییرات ذخیره شده است
                </>
              )}
            </p>
            <div className="flex gap-2">
              <Button variant="secondary" icon={<Undo2 className="size-4" />} disabled={!dirty || saving} onClick={() => setSelected(new Set(savedIds))}>
                بازگردانی
              </Button>
              <Button
                icon={<Save className="size-4" />}
                disabled={!dirty}
                loading={saving}
                onClick={() => role && void onSave(role, [...selected])}
              >
                ذخیره دسترسی‌ها
              </Button>
            </div>
          </div>
        )}
      </Card>
    </div>
  )
}
