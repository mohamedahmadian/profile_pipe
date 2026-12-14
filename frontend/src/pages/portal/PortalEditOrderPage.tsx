import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ArrowRight, Pencil } from 'lucide-react'
import { portalOrdersApi } from '@/api/services'
import { OrderWizard } from '@/components/orders/OrderWizard'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { ErrorState } from '@/components/ui/ErrorState'
import { PageSkeleton } from '@/components/ui/Feedback'
import { PageHeader } from '@/components/ui/PageHeader'
import { queryKeys } from '@/hooks/queries'
import { formatNumber } from '@/lib/format'

/** The buyer goes back to the registration step to change the items of an order that has no payment yet. */
export default function PortalEditOrderPage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const back = `/portal/orders/${id}`
  const query = useQuery({
    queryKey: [...queryKeys.order, 'buyer', id],
    queryFn: () => portalOrdersApi.get(id),
    staleTime: 0,
    refetchOnMount: 'always',
  })

  if (query.isLoading) return <PageSkeleton />
  if (query.isError || !query.data) {
    return (
      <Card>
        <ErrorState error={query.error} onRetry={() => void query.refetch()} />
      </Card>
    )
  }
  const order = query.data
  const editable = order.status === 'AWAITING_PAYMENT' && !order.payments.some((p) => p.status !== 'REJECTED')
  if (!editable) return <Navigate to={back} replace />

  return (
    <>
      <PageHeader
        icon={Pencil}
        title={`ویرایش سفارش شماره ${formatNumber(order.number)}`}
        description="تعداد کالاها را کم یا زیاد کنید، کالا را حذف کنید یا کالای جدید اضافه کنید"
        actions={
          <Link to={back}>
            <Button variant="secondary" size="sm" icon={<ArrowRight className="size-4" />}>
              بازگشت به سفارش
            </Button>
          </Link>
        }
      />
      <OrderWizard mode="buyer" order={order} onCancel={() => navigate(back)} onCreated={() => navigate(back, { replace: true })} />
    </>
  )
}
