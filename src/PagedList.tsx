import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useRef, useState, type ReactNode } from 'react'

const PAGE_SIZE = 40

export function PagedList<T>({
  items,
  label,
  children,
}: {
  items: T[]
  label: string
  children: (item: T, index: number) => ReactNode
}) {
  const [page, setPage] = useState(0)
  const top = useRef<HTMLDivElement>(null)
  if (items.length <= PAGE_SIZE) return <>{items.map(children)}</>
  const total = Math.ceil(items.length / PAGE_SIZE)
  const current = Math.min(page, total - 1)
  const start = current * PAGE_SIZE
  const end = Math.min(items.length, start + PAGE_SIZE)
  return (
    <>
      <div ref={top} className="pager" role="group" aria-label={label + ' pages'}>
        <small aria-live="polite">
          {start + 1}–{end} of {items.length}
        </small>
        <button
          className="icon"
          disabled={!current}
          aria-label={'Previous ' + label}
          onClick={() => setPage(current - 1)}
        >
          <ChevronLeft />
        </button>
        <select
          aria-label={label + ' page'}
          value={current}
          onChange={(e) => setPage(Number(e.target.value))}
        >
          {Array.from({ length: total }, (_, i) => (
            <option key={i} value={i}>
              {i + 1}
            </option>
          ))}
        </select>
        <button
          className="icon"
          disabled={current + 1 === total}
          aria-label={'Next ' + label}
          onClick={() => setPage(current + 1)}
        >
          <ChevronRight />
        </button>
      </div>
      {items.slice(start, end).map(children)}
      {end < items.length && (
        <button
          className="textLink"
          onClick={() => {
            setPage(current + 1)
            top.current?.scrollIntoView({ block: 'start' })
            top.current?.querySelector('select')?.focus({ preventScroll: true })
          }}
        >
          Show next {Math.min(PAGE_SIZE, items.length - end)} <ChevronRight />
        </button>
      )}
    </>
  )
}
