import { useNavigate, useSearchParams } from 'react-router-dom'
import { ShoppingCart } from 'lucide-react'
import { OrderWizard } from '@/components/orders/OrderWizard'
import { PageHeader } from '@/components/ui/PageHeader'

export default function PortalNewOrderPage() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const productId = params.get('product')
  return (
    <>
      <PageHeader icon={ShoppingCart} title="ثبت سفارش" description="کالاها و تعداد بسته را انتخاب کنید تا پیش‌فاکتور صادر شود" />
      <OrderWizard mode="buyer" initialProductId={productId} onCancel={() => navigate('/portal/orders')} onCreated={(order) => navigate(`/portal/orders/${order.id}`, { replace: true })} />
    </>
  )
}
