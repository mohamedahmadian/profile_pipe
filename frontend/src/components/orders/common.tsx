import { useId, useRef, useState, type ReactNode } from 'react'
import { useMutation } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Camera, Check, Copy, Loader2, X } from 'lucide-react'
import { getErrorMessage } from '@/api/client'
import { filesApi } from '@/api/services'
import { Button } from '@/components/ui/Button'
import { Textarea } from '@/components/ui/Field'
import { Modal } from '@/components/ui/Modal'
import { assetUrl, cn } from '@/lib/utils'
import type { UploadedFile } from '@/types'

/** Label / value row used in summaries. */
export function InfoRow({
  label,
  children,
  strong,
  tone,
}: {
  label: string
  children: ReactNode
  strong?: boolean
  tone?: 'success' | 'danger' | 'warning'
}) {
  return (
    <div className="flex items-start justify-between gap-4 py-2 text-sm">
      <dt className="shrink-0 text-muted">{label}</dt>
      <dd
        className={cn(
          'min-w-0 text-end',
          strong ? 'font-bold text-fg' : 'text-fg',
          tone === 'success' && 'font-bold text-success-fg',
          tone === 'danger' && 'font-bold text-danger-fg',
          tone === 'warning' && 'font-bold text-warning-fg',
        )}
      >
        {children}
      </dd>
    </div>
  )
}

/** Copies the text to the clipboard and shows a short confirmation. */
export function CopyButton({ text, label = 'کپی' }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <button
      type="button"
      onClick={() => {
        void navigator.clipboard?.writeText(text).then(() => {
          setCopied(true)
          window.setTimeout(() => setCopied(false), 1500)
        })
      }}
      aria-label={label}
      title={label}
      className="inline-flex size-7 items-center justify-center rounded-lg text-muted transition hover:bg-primary-soft hover:text-primary"
    >
      {copied ? <Check className="size-4 text-success" aria-hidden /> : <Copy className="size-4" aria-hidden />}
    </button>
  )
}

/** Image picker for receipts and scale tickets (opens the camera on phones). */
export function ImageUpload({
  value,
  onChange,
  label = 'افزودن تصویر',
  hint,
  error,
}: {
  value: UploadedFile | null
  onChange: (file: UploadedFile | null) => void
  label?: string
  hint?: string
  error?: string
}) {
  const inputId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const mutation = useMutation({
    mutationFn: filesApi.upload,
    onSuccess: (file) => onChange(file),
    onError: (err) => toast.error(getErrorMessage(err)),
  })

  if (value) {
    return (
      <div className="flex items-center gap-3 rounded-xl border border-line bg-surface-2 p-2.5">
        <img src={assetUrl(value.url) ?? ''} alt="تصویر بارگذاری‌شده" className="size-16 shrink-0 rounded-lg border border-line object-cover" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-fg">{value.originalName}</p>
          <p className="text-xs text-success-fg">بارگذاری شد</p>
        </div>
        <button
          type="button"
          onClick={() => onChange(null)}
          aria-label="حذف تصویر"
          className="rounded-lg p-2 text-muted transition hover:bg-danger-soft hover:text-danger-fg"
        >
          <X className="size-4" />
        </button>
      </div>
    )
  }

  return (
    <div>
      <label
        htmlFor={inputId}
        className={cn(
          'flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed px-4 py-5 text-center transition',
          error ? 'border-danger/60' : 'border-line hover:border-primary/60 hover:bg-primary-soft/40',
          mutation.isPending && 'pointer-events-none opacity-60',
        )}
      >
        {mutation.isPending ? <Loader2 className="size-6 animate-spin text-primary" /> : <Camera className="size-6 text-primary" aria-hidden />}
        <span className="text-sm font-medium text-fg">{mutation.isPending ? 'در حال بارگذاری...' : label}</span>
        {hint && <span className="text-xs text-muted">{hint}</span>}
      </label>
      <input
        ref={inputRef}
        id={inputId}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="sr-only"
        onChange={(event) => {
          const file = event.target.files?.[0]
          if (file) mutation.mutate(file)
          event.target.value = ''
        }}
      />
      {error && <p className="mt-1.5 text-xs text-danger-fg">{error}</p>}
    </div>
  )
}

/** Asks for a (possibly required) reason before a sensitive action. */
export function ReasonModal({
  open,
  title,
  description,
  label = 'توضیحات',
  required,
  confirmLabel,
  danger,
  loading,
  onConfirm,
  onClose,
}: {
  open: boolean
  title: string
  description?: string
  label?: string
  required?: boolean
  confirmLabel: string
  danger?: boolean
  loading?: boolean
  onConfirm: (note: string) => void
  onClose: () => void
}) {
  return (
    <Modal open={open} onClose={onClose} title={title} description={description} size="sm" dismissible={!loading}>
      {open && <ReasonForm {...{ label, required, confirmLabel, danger, loading, onConfirm, onClose }} />}
    </Modal>
  )
}

function ReasonForm({
  label,
  required,
  confirmLabel,
  danger,
  loading,
  onConfirm,
  onClose,
}: {
  label: string
  required?: boolean
  confirmLabel: string
  danger?: boolean
  loading?: boolean
  onConfirm: (note: string) => void
  onClose: () => void
}) {
  const [note, setNote] = useState('')
  const [error, setError] = useState<string>()
  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault()
        if (required && !note.trim()) return setError(`${label} را وارد کنید`)
        onConfirm(note.trim())
      }}
    >
      <Textarea
        label={label}
        required={required}
        rows={3}
        value={note}
        error={error}
        onChange={(event) => {
          setNote(event.target.value)
          setError(undefined)
        }}
        maxLength={300}
      />
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button variant="secondary" onClick={onClose} disabled={loading}>
          انصراف
        </Button>
        <Button type="submit" variant={danger ? 'danger' : 'primary'} loading={loading}>
          {confirmLabel}
        </Button>
      </div>
    </form>
  )
}
