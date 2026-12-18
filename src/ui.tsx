import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import {
  X,
  Copy,
  ExternalLink,
  ChevronRight,
  ArrowUpRight,
  ClipboardCheck,
  type LucideIcon,
} from 'lucide-react'
import { PagedList } from './PagedList'
import Prism from 'prismjs'
import 'prismjs/components/prism-c'
import 'prismjs/components/prism-cpp'
import { type User } from 'firebase/auth'
import type { Row, stats, mastery } from './model'
import type { ForgeDB, Change, Edit, Metadata } from './database'
import type { schedule } from './revisionPlan'
import type { State } from './cloud'

export function go(page: string) {
  window.location.hash = page
}
export type Dialog = { type: string; row?: Row; base?: Change[]; text?: string }
export interface Context {
  db: ForgeDB
  cloud?: typeof import('./cloud')
  user: User | null
  changes: Change[]
  map: Map<string, Change[]>
  rows: Row[]
  settings: Row
  topics: Row[]
  scores: Record<string, ReturnType<typeof mastery>>
  data: ReturnType<typeof stats>
  forecast: ReturnType<typeof schedule>
  state: State
  message: string
  last: string
  online: boolean
  retry: () => void
  open: (type: string, row?: Row, text?: string) => void
  close: () => void
  save: (edits: Edit[], message?: string) => Promise<boolean>
  notify: (text: string) => void
  timer: number
  focus: Metadata | null
}
export const AppContext = createContext<Context | null>(null)
export const useForge = () => useContext(AppContext)!
export function Modal({
  title,
  children,
  close,
  wide = false,
}: {
  title: string
  children: ReactNode
  close: () => void
  wide?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current!
    d.showModal()
    return () => d.close()
  }, [])
  return (
    <dialog
      ref={ref}
      className={wide ? 'wide' : ''}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
    >
      <div className="dialogTitle">
        <h2>{title}</h2>
        <button className="icon" aria-label="Close" onClick={close}>
          <X />
        </button>
      </div>
      <div className="dialogBody">{children}</div>
    </dialog>
  )
}
export function Heading({
  title,
  description,
  children,
}: {
  title: string
  description?: string
  children?: ReactNode
}) {
  return (
    <div className="heading">
      <div>
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      <div className="actions">{children}</div>
    </div>
  )
}
export function Panel({
  title,
  icon: Icon,
  aside,
  children,
  className = '',
}: {
  title?: string
  icon?: LucideIcon
  aside?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <section className={'panel ' + className}>
      {title && (
        <div className="panelTitle">
          <h2>
            {Icon && <Icon />}
            {title}
          </h2>
          {aside}
        </div>
      )}
      {children}
    </section>
  )
}
export function LinkTo({ page, children = 'View all' }: { page: string; children?: ReactNode }) {
  return (
    <a className="textLink" href={'#' + page}>
      {children}
      <ChevronRight size={15} />
    </a>
  )
}
export function Field({
  label,
  value = '',
  set,
  type = 'text',
  options,
  required,
  full,
  placeholder,
  min = 0,
  max,
}: {
  label: string
  value?: string
  set: (s: string) => void
  type?: string
  options?: string[]
  required?: boolean
  full?: boolean
  placeholder?: string
  min?: number
  max?: number
}) {
  const props = {
    value,
    required,
    onChange: (e: { target: { value: string } }) => set(e.target.value),
    placeholder,
  }
  return (
    <label className={full || type === 'textarea' || type === 'code' ? 'span' : ''}>
      {label}
      {options ? (
        <select {...props}>
          {!options.includes(value) && <option value={value}>{value || 'Select…'}</option>}
          {options.map((o) => (
            <option key={o}>{o}</option>
          ))}
        </select>
      ) : type === 'textarea' || type === 'code' ? (
        <textarea
          {...props}
          rows={type === 'code' ? 8 : 3}
          className={type}
          spellCheck={type !== 'code'}
        />
      ) : (
        <input
          {...props}
          type={type}
          min={type === 'number' ? min : undefined}
          max={max}
          step={type === 'number' ? 'any' : undefined}
        />
      )}
    </label>
  )
}
export function External({ url }: { url: string }) {
  return /^https?:\/\//i.test(url) ? (
    <a
      className="external"
      href={url}
      rel="noopener noreferrer"
      target={import.meta.env.MODE === 'android' ? '_self' : '_blank'}
      aria-label="Open original problem"
    >
      <ExternalLink />
    </a>
  ) : null
}
export function Code({ code }: { code: string }) {
  const [copied, set] = useState(false)
  const { notify } = useForge()
  return code ? (
    <div className="snippet">
      <div className="flex justify-between items-center">
        <small>C++17</small>
        <button
          className="subtle"
          onClick={() =>
            navigator.clipboard
              .writeText(code)
              .then(() => set(true))
              .catch(() => notify('Clipboard access denied. Select the code to copy.'))
          }
        >
          {copied ? <ClipboardCheck /> : <Copy />}
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <pre>
        <code dangerouslySetInnerHTML={{ __html: Prism.highlight(code, Prism.languages.cpp, 'cpp') }} />
      </pre>
    </div>
  ) : null
}
export function Empty({
  title,
  text,
  action,
  click,
}: {
  title: string
  text: string
  action?: string
  click?: () => void
}) {
  return (
    <div className="empty">
      <h3>{title}</h3>
      <p>{text}</p>
      {action && (
        <button onClick={click} className="secondary">
          {action}
          <ArrowUpRight />
        </button>
      )}
    </div>
  )
}
export function Bar({ value, color }: { value: number; color?: string }) {
  return (
    <div className="progress">
      <div style={{ width: Math.min(100, value) + '%', background: color }} />
    </div>
  )
}
export function Activity({ rows }: { rows: Row[] }) {
  const { open, map } = useForge()
  function hasProblem(id: string) {
    const current = map.get(id)?.[0]
    return current?.value.kind === 'problem' && !current.deleted
  }
  return (
    <PagedList label="activities" items={rows}>
      {(r) => (
        <button
          className="line"
          key={r.id}
          onClick={() => open(r.kind === 'problem' ? 'details' : 'view', r)}
        >
          <div>
            <b>{r.title}</b>
            <small>
              {r.date} · {r.kind} {r.grade || r.status || ''}
            </small>
          </div>
          <span>
            {r.minutes && r.minutes + ' min'} {r.problem && hasProblem(r.problem) && '•'}{' '}
            <ChevronRight />
          </span>
        </button>
      )}
    </PagedList>
  )
}
export function useClock(start: number) {
  const [now, set] = useState(Date.now)
  useEffect(() => {
    if (!start) return
    const interval = setInterval(() => set(Date.now()), 1000)
    return () => clearInterval(interval)
  }, [start])
  return start ? Math.max(0, Math.floor((now - start) / 1000)) : 0
}
export const clock = (seconds: number) =>
  [Math.floor(seconds / 60), seconds % 60].map((n) => String(n).padStart(2, '0')).join(':')
