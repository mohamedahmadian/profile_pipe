import { useRef, useState } from 'react'
import { ImagePlus, Trash2, UploadCloud } from 'lucide-react'
import { filesApi } from '@/api/services'
import { Button } from '@/components/ui/Button'
import { assetUrl, cn, formatBytes } from '@/lib/utils'
import type { ProductImage } from '@/types'

export const MAX_PRODUCT_IMAGES = 10
const MAX_IMAGE_BYTES = 2 * 1024 * 1024
const ACCEPTED = ['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/svg+xml']

/** A picture in the form: already stored (`fileId`) or chosen by the user and uploaded when the form is saved (`file`). */
export interface PickedImage {
  key: string
  src: string
  fileId?: string
  file?: File
}

export const fromStored = (image: ProductImage): PickedImage => ({ key: image.id, src: assetUrl(image.url) ?? '', fileId: image.id })

function fromFile(file: File): PickedImage {
  return { key: `${file.name}-${file.size}-${Math.random().toString(36).slice(2)}`, src: URL.createObjectURL(file), file }
}

const release = (image: PickedImage) => {
  if (image.file) URL.revokeObjectURL(image.src)
}

/** Validates the chosen files; returns the accepted ones and the first error message. */
function pickFiles(files: FileList | null, room: number) {
  const accepted: PickedImage[] = []
  let error: string | null = null
  for (const file of Array.from(files ?? [])) {
    if (accepted.length >= room) {
      error = `حداکثر ${MAX_PRODUCT_IMAGES.toLocaleString('fa-IR')} تصویر اضافه مجاز است`
      break
    }
    if (!ACCEPTED.includes(file.type)) error = 'فقط تصاویر PNG، JPG، WEBP، GIF یا SVG مجاز است'
    else if (file.size > MAX_IMAGE_BYTES) error = `حداکثر حجم هر تصویر ۲ مگابایت است (${file.name}: ${formatBytes(file.size)})`
    else accepted.push(fromFile(file))
  }
  return { accepted, error }
}

/** Uploads the pictures that were just chosen and returns the stored file id of every picture, in order. */
export async function uploadPicked(images: PickedImage[]) {
  const ids: string[] = []
  for (const image of images) ids.push(image.file ? (await filesApi.upload(image.file)).id : (image.fileId as string))
  return ids
}

/** A single picture: the main picture ("logo") of a product, or the picture of a product group. */
export function ProductLogoField({
  value,
  onChange,
  label = 'تصویر اصلی (لوگوی کالا)',
  hint = 'این تصویر در لیست کالاها و صفحه قیمت‌ها نمایش داده می‌شود؛ بدون تصویر، تصویر گروه یا آیکن پیش‌فرض نمایش داده می‌شود',
}: {
  value: PickedImage | null
  onChange: (value: PickedImage | null) => void
  label?: string
  hint?: string
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [error, setError] = useState<string | null>(null)

  const onFiles = (files: FileList | null) => {
    const { accepted, error: message } = pickFiles(files, 1)
    setError(message)
    if (accepted.length === 0) return
    if (value) release(value)
    onChange(accepted[0])
  }

  return (
    <div>
      <p className="mb-1.5 text-[13px] font-medium text-fg">{label}</p>
      <div className="flex items-center gap-4 rounded-xl border border-line bg-surface-2 p-3">
        <div className="flex size-24 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-dashed border-line bg-surface">
          {value ? <img src={value.src} alt={label} className="size-full object-contain p-1" /> : <ImagePlus className="size-8 text-muted" aria-hidden />}
        </div>
        <div className="min-w-0 space-y-2">
          <p className="text-xs text-muted">{hint}</p>
          <div className="flex flex-wrap gap-2">
            <Button variant="soft" size="sm" icon={<UploadCloud className="size-4" />} onClick={() => inputRef.current?.click()}>
              {value ? 'تغییر تصویر' : 'انتخاب تصویر'}
            </Button>
            {value && (
              <Button
                variant="ghost"
                size="sm"
                icon={<Trash2 className="size-4" />}
                onClick={() => {
                  release(value)
                  onChange(null)
                }}
              >
                حذف
              </Button>
            )}
          </div>
        </div>
        <input
          ref={inputRef}
          type="file"
          accept={ACCEPTED.join(',')}
          className="sr-only"
          tabIndex={-1}
          aria-label={`انتخاب ${label}`}
          onChange={(event) => {
            onFiles(event.target.files)
            event.target.value = ''
          }}
        />
      </div>
      {error && (
        <p role="alert" className="mt-1.5 text-xs text-danger-fg">
          {error}
        </p>
      )}
    </div>
  )
}

/** Extra pictures showing other details of a product. */
export function ProductGalleryField({ value, onChange }: { value: PickedImage[]; onChange: (value: PickedImage[]) => void }) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [error, setError] = useState<string | null>(null)
  const full = value.length >= MAX_PRODUCT_IMAGES

  const onFiles = (files: FileList | null) => {
    const { accepted, error: message } = pickFiles(files, MAX_PRODUCT_IMAGES - value.length)
    setError(message)
    if (accepted.length > 0) onChange([...value, ...accepted])
  }

  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <p className="text-[13px] font-medium text-fg">تصاویر تکمیلی</p>
        <span className="text-xs text-muted">
          {value.length.toLocaleString('fa-IR')} از {MAX_PRODUCT_IMAGES.toLocaleString('fa-IR')}
        </span>
      </div>
      <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-5">
        {value.map((image, index) => (
          <li key={image.key} className="group relative aspect-square overflow-hidden rounded-xl border border-line bg-surface-2">
            <img src={image.src} alt={`تصویر تکمیلی ${(index + 1).toLocaleString('fa-IR')}`} className="size-full object-cover" />
            <button
              type="button"
              aria-label="حذف تصویر"
              onClick={() => {
                release(image)
                onChange(value.filter((item) => item.key !== image.key))
              }}
              className="absolute end-1 top-1 flex size-7 items-center justify-center rounded-lg bg-surface/90 text-danger-fg shadow-card transition hover:bg-danger-soft"
            >
              <Trash2 className="size-4" />
            </button>
          </li>
        ))}
        {!full && (
          <li className="aspect-square">
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className={cn(
                'flex size-full flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-line text-center text-xs text-muted transition',
                'hover:border-primary/60 hover:bg-primary-soft/40 hover:text-primary',
              )}
            >
              <ImagePlus className="size-6" aria-hidden />
              افزودن تصویر
            </button>
          </li>
        )}
      </ul>
      <input
        ref={inputRef}
        type="file"
        multiple
        accept={ACCEPTED.join(',')}
        className="sr-only"
        tabIndex={-1}
        aria-label="انتخاب تصاویر تکمیلی کالا"
        onChange={(event) => {
          onFiles(event.target.files)
          event.target.value = ''
        }}
      />
      <p className="mt-1.5 text-xs text-muted">برای نمایش سایر مشخصات کالا؛ PNG، JPG، WEBP، GIF یا SVG — حداکثر ۲ مگابایت برای هر تصویر</p>
      {error && (
        <p role="alert" className="mt-1 text-xs text-danger-fg">
          {error}
        </p>
      )}
    </div>
  )
}
