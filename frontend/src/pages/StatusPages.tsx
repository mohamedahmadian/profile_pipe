import { Link, Navigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { Compass, ShieldAlert } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { useIsBuyer } from '@/hooks/useIsBuyer'

function StatusPage({ code, title, description, icon: Icon }: { code: string; title: string; description: string; icon: typeof Compass }) {
  return (
    <motion.div initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} className="flex min-h-[60dvh] flex-col items-center justify-center px-4 text-center">
      <div className="bg-brand-gradient mb-6 flex size-24 items-center justify-center rounded-3xl text-white shadow-[0_20px_40px_-16px_rgb(99_102_241/0.9)]">
        <Icon className="size-12" strokeWidth={1.5} aria-hidden />
      </div>
      <p className="text-brand-gradient text-6xl font-extrabold" aria-hidden>
        {code}
      </p>
      <h1 className="mt-3 text-xl font-extrabold text-fg">{title}</h1>
      <p className="mt-2 max-w-md text-sm text-muted">{description}</p>
      <Link to="/" className="mt-6">
        <Button size="lg">بازگشت به صفحه اصلی</Button>
      </Link>
    </motion.div>
  )
}

export function ForbiddenPage() {
  const isBuyer = useIsBuyer()
  if (isBuyer) return <Navigate to="/portal/dashboard" replace />
  return <StatusPage code="۴۰۳" icon={ShieldAlert} title="دسترسی غیرمجاز" description="شما به این صفحه دسترسی ندارید. در صورت نیاز با مدیر سیستم تماس بگیرید." />
}

export function NotFoundPage() {
  return <StatusPage code="۴۰۴" icon={Compass} title="صفحه پیدا نشد" description="آدرس واردشده وجود ندارد یا جابه‌جا شده است." />
}
