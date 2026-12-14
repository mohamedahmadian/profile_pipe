import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { animate, motion } from 'framer-motion'
import { KeyRound, LayoutDashboard, ShieldCheck, UserCheck, UserX, Users, type LucideIcon } from 'lucide-react'
import { PageHeader } from '@/components/ui/PageHeader'
import { Avatar, Card, CardHeader } from '@/components/ui/Card'
import { Badge, EmptyState, Skeleton } from '@/components/ui/Feedback'
import { ErrorState } from '@/components/ui/ErrorState'
import { useAuth } from '@/context/AuthContext'
import { useDashboard } from '@/hooks/queries'
import { formatJalaliDate } from '@/lib/date'
import { assetUrl, cn } from '@/lib/utils'

function CountUp({ value }: { value: number }) {
  const [display, setDisplay] = useState(0)
  useEffect(() => {
    const controls = animate(0, value, { duration: 0.9, ease: 'easeOut', onUpdate: (v) => setDisplay(Math.round(v)) })
    return () => controls.stop()
  }, [value])
  return <>{display.toLocaleString('fa-IR')}</>
}

interface StatProps {
  label: string
  value: number
  icon: LucideIcon
  gradient: string
  index: number
}

function StatCard({ label, value, icon: Icon, gradient, index }: StatProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.07, duration: 0.35 }}
      whileHover={{ y: -4 }}
    >
      <Card className="relative overflow-hidden p-5">
        <div className={cn('pointer-events-none absolute -start-8 -top-8 size-28 rounded-full bg-gradient-to-br opacity-20 blur-xl', gradient)} aria-hidden />
        <div className="relative flex items-center justify-between gap-3">
          <div>
            <p className="text-[13px] text-muted">{label}</p>
            <p className="mt-1 text-3xl font-extrabold text-fg">
              <CountUp value={value} />
            </p>
          </div>
          <div className={cn('flex size-12 items-center justify-center rounded-2xl bg-gradient-to-br text-white shadow-lg', gradient)}>
            <Icon className="size-6" strokeWidth={1.8} aria-hidden />
          </div>
        </div>
      </Card>
    </motion.div>
  )
}

export default function DashboardPage() {
  const { user, can } = useAuth()
  const allowed = can('dashboard.view')
  const { data, isLoading, isError, error, refetch } = useDashboard()

  const header = (
    <PageHeader
      icon={LayoutDashboard}
      title="داشبورد"
      description={`خوش آمدید ${user?.fullName ?? ''}؛ خلاصه‌ای از وضعیت سیستم را در این صفحه ببینید.`}
    />
  )

  if (!allowed) {
    return (
      <>
        {header}
        <Card>
          <EmptyState icon={ShieldCheck} title="به پنل خوش آمدید" description="شما به آمار داشبورد دسترسی ندارید؛ از منوی کناری به بخش‌های مجاز خود بروید." />
        </Card>
      </>
    )
  }

  if (isError) {
    return (
      <>
        {header}
        <Card>
          <ErrorState error={error} onRetry={() => void refetch()} />
        </Card>
      </>
    )
  }

  const total = data?.roleDistribution.reduce((sum, r) => sum + r.count, 0) ?? 0

  return (
    <>
      {header}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {isLoading || !data ? (
          Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-[104px] rounded-2xl" />)
        ) : (
          <>
            <StatCard index={0} label="کل کاربران" value={data.totalUsers} icon={Users} gradient="from-indigo-500 to-violet-500" />
            <StatCard index={1} label="کاربران فعال" value={data.activeUsers} icon={UserCheck} gradient="from-emerald-500 to-teal-400" />
            <StatCard index={2} label="کاربران غیرفعال" value={data.inactiveUsers} icon={UserX} gradient="from-rose-500 to-orange-400" />
            <StatCard index={3} label="نقش‌های تعریف‌شده" value={data.totalRoles} icon={ShieldCheck} gradient="from-sky-500 to-cyan-400" />
          </>
        )}
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader
            title="جدیدترین کاربران"
            description="آخرین کاربران ثبت‌شده در سیستم"
            icon={<Users className="size-5" />}
            action={
              can('users.list') && (
                <Link to="/users" className="text-xs font-medium text-primary hover:underline">
                  مشاهده همه
                </Link>
              )
            }
          />
          {isLoading || !data ? (
            <div className="space-y-3 p-5">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-12" />
              ))}
            </div>
          ) : data.recentUsers.length === 0 ? (
            <EmptyState icon={Users} title="کاربری ثبت نشده است" description="پس از افزودن کاربران، در این بخش نمایش داده می‌شوند." />
          ) : (
            <ul className="divide-y divide-line">
              {data.recentUsers.map((u, i) => (
                <motion.li
                  key={u.id}
                  initial={{ opacity: 0, x: 14 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.15 + i * 0.06 }}
                  className="flex items-center gap-3 px-5 py-3"
                >
                  <Avatar name={u.fullName} src={assetUrl(u.avatarUrl)} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold text-fg">{u.fullName}</p>
                    <p dir="ltr" className="truncate text-start text-xs text-muted">
                      {u.email}
                    </p>
                  </div>
                  <div className="hidden flex-wrap justify-end gap-1 sm:flex">
                    {u.roles.map((r) => (
                      <Badge key={r.id}>{r.title}</Badge>
                    ))}
                  </div>
                  <span className="text-xs text-muted">{formatJalaliDate(u.createdAt)}</span>
                </motion.li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader title="توزیع نقش‌ها" description="تعداد کاربران هر نقش" icon={<KeyRound className="size-5" />} />
          <div className="space-y-4 p-5">
            {isLoading || !data ? (
              Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-10" />)
            ) : data.roleDistribution.length === 0 ? (
              <EmptyState icon={ShieldCheck} title="نقشی تعریف نشده است" />
            ) : (
              data.roleDistribution.map((role, i) => {
                const percent = total ? Math.round((role.count / total) * 100) : 0
                return (
                  <div key={role.id}>
                    <div className="mb-1.5 flex items-center justify-between text-[13px]">
                      <span className="font-medium text-fg">{role.title}</span>
                      <span className="text-muted">
                        {role.count.toLocaleString('fa-IR')} کاربر ({percent.toLocaleString('fa-IR')}٪)
                      </span>
                    </div>
                    <div className="h-2.5 overflow-hidden rounded-full bg-surface-2">
                      <motion.div
                        className="bg-brand-gradient h-full rounded-full"
                        initial={{ width: 0 }}
                        animate={{ width: `${percent}%` }}
                        transition={{ duration: 0.8, delay: 0.2 + i * 0.1, ease: 'easeOut' }}
                      />
                    </div>
                  </div>
                )
              })
            )}
          </div>
        </Card>
      </div>
    </>
  )
}
