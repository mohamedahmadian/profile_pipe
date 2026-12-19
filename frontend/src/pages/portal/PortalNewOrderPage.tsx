import { useEffect, useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { ShoppingCart } from 'lucide-react'
import { OrderWizard } from '@/components/orders/OrderWizard'
import { Button } from '@/components/ui/Button'
import { Modal } from '@/components/ui/Modal'
import { PageHeader } from '@/components/ui/PageHeader'
import { useAuth } from '@/context/AuthContext'
import { usePortalCart } from '@/hooks/usePortalCart'
import { clearPortalCart } from '@/lib/portalCart'

export default function PortalNewOrderPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const [params] = useSearchParams()
  const productId = params.get('product')
  const { user } = useAuth()
  const { hasItems } = usePortalCart()
  const isCart = location.pathname === '/portal/cart'
  /** Ask only when entering «ثبت سفارش جدید»; adding items on this visit must not reopen the dialog. */
  const [askResume, setAskResume] = useState(() => !isCart && !productId && hasItems)

  useEffect(() => {
    setAskResume(!isCart && !productId && hasItems)
    // hasItems is read on navigation only, so filling the cart on this page does not prompt.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isCart, productId, location.pathname])

  const startEmpty = () => {
    if (user?.id) clearPortalCart(user.id)
    setAskResume(false)
  }

  return (
    <>
      <div id="order-page-header" className="relative">
        <PageHeader
          icon={ShoppingCart}
          title={isCart ? 'سبد خرید' : 'ثبت سفارش'}
          description="کالاها و تعداد بسته را انتخاب کنید تا پیش‌فاکتور صادر شود"
        />
      </div>
      {askResume ? (
        <Modal
          open
          onClose={() => {
            const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0
            if (idx > 0) navigate(-1)
            else navigate('/portal/orders')
          }}
          title="سبد خرید قبلی"
          description="سبد خرید قبلی هنوز کالا دارد. می‌توانید همان را ادامه دهید یا سفارش خالی شروع کنید."
          size="sm"
          footer={
            <>
              <Button variant="secondary" onClick={startEmpty}>
                شروع سفارش خالی
              </Button>
              <Button onClick={() => navigate('/portal/cart', { replace: true })}>ادامه سبد قبلی</Button>
            </>
          }
        >
          <p className="text-sm leading-7 text-muted">اگر سفارش خالی را انتخاب کنید، کالاهای سبد فعلی پاک می‌شوند.</p>
        </Modal>
      ) : (
        <OrderWizard
          key={isCart ? 'cart' : productId ? `product-${productId}` : 'new'}
          mode="buyer"
          cartPage={isCart}
          initialProductId={productId}
          onCancel={() => navigate('/portal/orders')}
          onCreated={(order) => navigate(`/portal/orders/${order.id}`, { replace: true })}
        />
      )}
    </>
  )
}
