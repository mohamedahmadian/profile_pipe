import { RefreshCw, WifiOff } from 'lucide-react'
import { getErrorMessage } from '@/api/client'
import { Button } from './Button'
import { EmptyState } from './Feedback'

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  return (
    <EmptyState
      icon={WifiOff}
      title="خطا در دریافت اطلاعات"
      description={getErrorMessage(error)}
      action={
        onRetry && (
          <Button variant="soft" icon={<RefreshCw className="size-4" />} onClick={onRetry}>
            تلاش مجدد
          </Button>
        )
      }
    />
  )
}
