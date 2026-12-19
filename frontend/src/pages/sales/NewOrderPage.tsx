import { useNavigate } from 'react-router-dom'
import { Plus } from 'lucide-react'
import { OrderWizard } from '@/components/orders/OrderWizard'
import { PageHeader } from '@/components/ui/PageHeader'

export default function NewOrderPage() {
  const navigate = useNavigate()
  return (
    <>
      <div id="order-page-header" className="relative">
        <PageHeader icon={Plus} title="سفارش جدید" description="مشتری و کالاها را انتخاب کنید تا پیش‌فاکتور صادر شود" />
      </div>
      <OrderWizard mode="staff" onCancel={() => navigate('/orders')} onCreated={(order) => navigate(`/orders/${order.id}`, { replace: true })} />
    </>
  )
}
