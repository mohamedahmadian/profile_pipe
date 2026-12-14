import { useParams } from 'react-router-dom'
import { OrderDetailView } from '@/components/orders/OrderDetailView'

export default function OrderDetailPage() {
  const { id = '' } = useParams()
  return <OrderDetailView orderId={id} mode="staff" backTo="/orders" />
}
