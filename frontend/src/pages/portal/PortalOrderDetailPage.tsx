import { useParams } from 'react-router-dom'
import { OrderDetailView } from '@/components/orders/OrderDetailView'

export default function PortalOrderDetailPage() {
  const { id = '' } = useParams()
  return <OrderDetailView orderId={id} mode="buyer" backTo="/portal/orders" />
}
