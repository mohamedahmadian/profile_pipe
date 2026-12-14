import { Fragment } from 'react'
import { Link } from 'react-router-dom'
import { ChevronLeft, Home } from 'lucide-react'

export interface Crumb {
  label: string
  to?: string
}

export function Breadcrumb({ items }: { items: Crumb[] }) {
  return (
    <nav aria-label="مسیر صفحه" className="mb-4">
      <ol className="flex flex-wrap items-center gap-1.5 text-xs text-muted">
        <li>
          <Link to="/" className="flex items-center gap-1 rounded-md px-1 py-0.5 transition hover:text-primary" aria-label="خانه">
            <Home className="size-3.5" aria-hidden />
          </Link>
        </li>
        {items.map((item, index) => {
          const last = index === items.length - 1
          return (
            <Fragment key={`${item.label}-${index}`}>
              <li aria-hidden>
                <ChevronLeft className="size-3.5 opacity-60" />
              </li>
              <li>
                {item.to && !last ? (
                  <Link to={item.to} className="rounded-md px-1 py-0.5 transition hover:text-primary">
                    {item.label}
                  </Link>
                ) : (
                  <span aria-current={last ? 'page' : undefined} className={last ? 'font-semibold text-fg' : undefined}>
                    {item.label}
                  </span>
                )}
              </li>
            </Fragment>
          )
        })}
      </ol>
    </nav>
  )
}
