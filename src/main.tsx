import { useEffect, useMemo, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { useLiveQuery } from 'dexie-react-hooks'
import type { User } from 'firebase/auth'
import { registerSW } from 'virtual:pwa-register'
import {
  LayoutDashboard,
  Map,
  SquareCode,
  History,
  CalendarDays,
  BookOpen,
  BrainCircuit,
  Trophy,
  TimerReset,
  NotebookPen,
  Settings2,
  Search,
  PanelLeft,
  Smartphone,
  CloudOff,
  CloudCheck,
  Cloud,
  RefreshCw,
  ChevronDown,
  Menu,
  X,
  Sun,
  Moon,
  Timer,
  TriangleAlert,
  Download,
} from 'lucide-react'
import './styles.css'
import '@fontsource-variable/inter/index.css'
import type { State } from './cloud'
import { android } from './device'
import { AppContext, type Dialog, type Context, go, Modal, useForge, clock, useClock } from './ui'
import { ForgeDB, heads, live } from './database'
import { create, day, stats, mastery, num, type Row } from './model'
import { curriculum } from './library'
import { Dashboard, Planner, TimerDialog } from './Dashboard'
import { Problems, Editor, Details, View, Journal, Contests } from './Records'
import { Revisions } from './Revisions'
import { schedule } from './revisionPlan'
import { Review, ReviewSprint } from './Recall'
import { WeeklyReview } from './WeeklyReview'
import { Roadmap, Topic, Lab, Vault } from './Training'
import { Settings, DataDialog } from './Settings'
import { MockRounds, RoundReminder } from './MockRounds'

const pages = {
  dashboard: ['Dashboard', LayoutDashboard, Dashboard],
  roadmap: ['Roadmap', Map, Roadmap],
  problems: ['Problems', SquareCode, Problems],
  revisions: ['Revisions', History, Revisions],
  planner: ['Daily planner', CalendarDays, Planner],
  journal: ['Why I failed', NotebookPen, Journal],
  contests: ['Contests', Trophy, Contests],
  mocks: ['Mock rounds', TimerReset, MockRounds],
  lab: ['Pattern lab', BrainCircuit, Lab],
  vault: ['C++ vault', BookOpen, Vault],
  settings: ['Settings & data', Settings2, Settings],
} as const
type Page = keyof typeof pages
const routes = Object.keys(pages) as Page[]
const current = () => routes.find((k) => k === location.hash.slice(1)) || 'dashboard'
type Services = typeof import('./cloud')
function Root({ cloud }: { cloud?: Services }) {
  const auth = cloud?.auth
  const [user, setUser] = useState<User | null | undefined>(auth ? undefined : null)
  const [error, setError] = useState('')
  useEffect(() => {
    if (cloud && auth) return cloud.onAuthStateChanged(auth, setUser, (e) => setError(e.message))
  }, [cloud, auth])
  if (user === undefined) return <div className="empty">{error || 'Opening your workspace…'}</div>
  return <Workspace key={user?.uid || 'guest'} user={user} cloud={cloud} />
}
function Workspace({ user, cloud }: { user: User | null; cloud?: Services }) {
  const [db] = useState(() => new ForgeDB(user?.uid || 'guest'))
  const changes = useLiveQuery(() => db.changes.orderBy('updated').reverse().toArray(), [db])
  const last = useLiveQuery(() => db.meta.get('last'), [db])
  const [state, report] = useState<State>(user ? 'Synchronizing' : 'Local only')
  const [message, setMessage] = useState('')
  const [online, setOnline] = useState(navigator.onLine)
  const [cycle, retry] = useState(0)
  const [page, setPage] = useState(current)
  const [dialog, setDialog] = useState<Dialog>()
  const [toast, notify] = useState('')
  const [drawer, setDrawer] = useState(false)
  const [collapsed, collapse] = useState(false)
  const focus = useLiveQuery(async () => (await db.meta.get('timer')) ?? null, [db])
  const timer = num(focus?.value)
  const [today, update] = useState(day())
  const [install, setInstall] = useState<Event & { prompt: () => Promise<void> }>()
  const [updateSW, setUpdateSW] = useState<() => void>()
  useEffect(() => {
    if (!android) {
      const refresh = registerSW({ onNeedRefresh: () => setUpdateSW(() => () => refresh(true)) })
    }
    const listen = (e: Event) => {
      e.preventDefault()
      setInstall(e as typeof install)
    }
    window.addEventListener('beforeinstallprompt', listen)
    const network = () => setOnline(navigator.onLine)
    const route = () => {
      setPage(current())
      setDrawer(false)
      setDialog(undefined)
      window.scrollTo(0, 0)
    }
    const keys = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrawer(false)
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        if (!document.querySelector('dialog')) setDialog({ type: 'search' })
      }
      if (
        e.key === 'n' &&
        !e.ctrlKey &&
        !e.metaKey &&
        !document.querySelector('dialog') &&
        !/INPUT|TEXTAREA|SELECT/.test((e.target as Element).tagName)
      )
        setDialog({ type: 'edit', row: create('problem') })
    }
    window.addEventListener('hashchange', route)
    window.addEventListener('online', network)
    window.addEventListener('offline', network)
    window.addEventListener('keydown', keys)
    if (android)
      window.forgeBack = () => {
        const active = document.querySelector('dialog[open]')
        if (active) active.dispatchEvent(new Event('cancel', { cancelable: true }))
        else if (document.querySelector('.drawer')) setDrawer(false)
        else return false
        return true
      }
    const midnight = setInterval(() => update(day()), 30000)
    return () => {
      delete window.forgeBack
      clearInterval(midnight)
      window.removeEventListener('hashchange', route)
      window.removeEventListener('online', network)
      window.removeEventListener('offline', network)
      window.removeEventListener('keydown', keys)
      window.removeEventListener('beforeinstallprompt', listen)
      db.close()
    }
  }, [db])
  useEffect(() => {
    if (!toast) return
    const id = setTimeout(() => notify(''), 4500)
    return () => clearTimeout(id)
  }, [toast])
  useEffect(() => {
    if (android || online) return
    // A tab reloaded offline can miss the browser's online event.
    const check = window.setInterval(() => {
      if (navigator.onLine) setOnline(true)
    }, 5000)
    return () => window.clearInterval(check)
  }, [online])
  useEffect(() => {
    if (cloud && user && online)
      return cloud.synchronize(db, (s, m = '') => {
        report(s)
        setMessage(m)
      })
    report(online ? 'Local only' : 'Offline')
  }, [user, db, cycle, online, cloud])
  useEffect(() => {
    if (state !== 'Sync failed') return
    const id = setTimeout(() => retry((c) => c + 1), 30000)
    return () => clearTimeout(id)
  }, [state])
  const derived = useMemo(() => {
    const map = heads(changes || []),
      rows = live(map)
    const settings =
      rows.find((r) => r.id === 'settings') ||
      create('settings', {
        id: 'settings',
        title: 'Preferences',
        budget: '150',
        weekly: '900',
        theme: 'Dark',
        name: 'Sathya Sai',
      })
    const custom = rows.filter((r) => r.kind === 'topic')
    const topics = [...curriculum.filter((t) => !map.has(t.id)), ...custom].sort(
      (a, b) => num(a.order) - num(b.order),
    )
    const scores = Object.fromEntries(
      topics.map((t) => [t.title, mastery(rows, t.title, settings, today)]),
    )
    const data = stats(rows, today)
    const forecast = schedule(data.problems, data.revisions, today)
    return { settings, map, rows, topics, scores, data, forecast }
  }, [changes, today])
  const { settings, map, data } = derived
  useEffect(() => {
    document.documentElement.dataset.theme = settings.theme
  }, [settings.theme])
  if (!changes || focus === undefined) return <div className="empty">Loading local records…</div>
  const ctx: Context = {
    ...derived,
    cloud,
    db,
    user,
    changes,
    state,
    message,
    last: last?.value || '',
    online,
    retry: () => retry((c) => c + 1),
    notify,
    timer,
    focus,
    open: (type, row, text) => {
      const base = row ? map.get(row.id) : undefined
      const previous = dialog?.row
      if (
        row &&
        previous?.id === row.id &&
        dialog?.base &&
        dialog.base[0].op !== base?.[0]?.op &&
        ['edit', 'delete', 'review'].includes(type)
      ) {
        setDialog({ type: 'versions', row, base })
        return
      }
      if (base && base.length > 1 && !['conflict', 'versions', 'details', 'view'].includes(type)) {
        setDialog({ type: 'conflict', row, base })
        return
      }
      setDrawer(false)
      setDialog({ type, row, text, base })
    },
    close: () => setDialog(undefined),
    save: async (edits, msg = 'Saved') => {
      try {
        for (const e of edits)
          if (!e.base && (map.get(e.value.id)?.length || 0) > 1)
            throw Error('Resolve conflicting versions in Settings first.')
        await db.commit(edits.map((e) => ({ ...e, base: e.base || map.get(e.value.id) })))
        if (msg) notify(msg)
        return true
      } catch (e) {
        notify(String(e))
        return false
      }
    },
  }
  const [title, , PageComponent] = pages[page]
  const conflicts = [...map.values()].some((v) => v.length > 1)
  const status = conflicts
    ? 'Conflict detected'
    : android
      ? 'On this device'
      : user && state === 'Synced' && changes.some((c) => c.pending)
        ? 'Pending changes'
        : state
  const Status =
    conflicts || state === 'Sync failed'
      ? TriangleAlert
      : android
        ? Smartphone
        : !online
          ? CloudOff
          : state === 'Synced'
            ? CloudCheck
            : state === 'Synchronizing'
              ? RefreshCw
              : Cloud
  function nav(list: Page[], compact = false) {
    return list.map((route) => {
      const [name, Icon] = pages[route]
      return (
        <a
          key={route}
          className={route === page ? 'selected' : ''}
          aria-current={route === page ? 'page' : undefined}
          href={'#' + route}
          onClick={() => setDrawer(false)}
          title={name}
        >
          <Icon />
          <span>{compact && route === 'dashboard' ? 'Home' : name}</span>
          {route === 'revisions' && data.due.length > 0 && <em>{data.due.length}</em>}
        </a>
      )
    })
  }
  return (
    <AppContext.Provider value={ctx}>
      <div className={'app ' + (drawer ? 'drawer ' : '') + (collapsed ? 'collapsed' : '')}>
        {drawer && (
          <button aria-label="Dismiss menu" className="shade" onClick={() => setDrawer(false)} />
        )}
        <aside className="sidebar">
          <div className="brand">
            <img src="/forge-192.png" alt="" />
            <span>
              DSA <strong>Forge</strong>
            </span>
            <button className="mobile icon" onClick={() => setDrawer(false)} aria-label="Close menu">
              <X />
            </button>
          </div>
          <nav>
            <small>Workspace</small>
            {nav(routes.slice(0, 5))}
            <small>Training</small>
            {nav(routes.slice(5, -1))}
          </nav>
          <nav className="bottom">
            {install && (
              <button
                onClick={() => {
                  void install.prompt()
                  setInstall(undefined)
                }}
              >
                <Download />
                Install app
              </button>
            )}
            {nav(['settings'])}
          </nav>
          <button className="profile" onClick={() => ctx.open('account')}>
            <b>
              {(settings.name || 'Sathya Sai')
                .split(' ')
                .map((x) => x[0])
                .join('')
                .slice(0, 2)}
            </b>
            <span>
              {settings.name}
              <small>{user?.email || 'Local workspace'}</small>
            </span>
            <ChevronDown />
          </button>
        </aside>
        <div className="workspace">
          <header>
            <button className="mobile icon" onClick={() => setDrawer(true)} aria-label="Open menu">
              <Menu />
            </button>
            <button
              className="desktop icon"
              aria-label="Toggle sidebar"
              onClick={() => collapse(!collapsed)}
            >
              <PanelLeft />
            </button>
            <h2>
              {android ? (
                <span className="wordmark" aria-label={title}>
                  DSA <strong>Forge</strong>
                </span>
              ) : (
                title
              )}
            </h2>
            <div className="actions">
              {timer > 0 && (
                <button className="textLink" onClick={() => ctx.open('timer')}>
                  <Timer />
                  <Elapsed start={timer} />
                </button>
              )}
              <button className="search" aria-label="Search" onClick={() => ctx.open('search')}>
                <Search />
                <span>Search anything…</span>
                <kbd>⌘ K</kbd>
              </button>
              <button
                className={'sync ' + (conflicts ? 'warn' : '')}
                aria-label={status}
                onClick={() => ctx.open('account')}
              >
                <Status />
                <span>{status}</span>
              </button>
              <button
                className="icon theme"
                aria-label="Toggle theme"
                onClick={() =>
                  ctx.save(
                    [{ value: { ...settings, theme: settings.theme === 'Light' ? 'Dark' : 'Light' } }],
                    '',
                  )
                }
              >
                {settings.theme === 'Light' ? <Moon /> : <Sun />}
              </button>
            </div>
          </header>
          <main>
            {page !== 'mocks' && <RoundReminder />}
            {updateSW && (
              <button className="secondary" onClick={updateSW}>
                Update available · Reload
              </button>
            )}
            <PageComponent key={page} />
          </main>
          {android && (
            <nav className="quickTabs" aria-label="Quick access">
              {nav(['dashboard', 'roadmap', 'problems', 'revisions'], true)}
            </nav>
          )}
        </div>
      </div>
      {dialog && <Dialogs key={dialog.type + dialog.row?.id} dialog={dialog} />}
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </AppContext.Provider>
  )
}
function Elapsed({ start }: { start: number }) {
  return <>{clock(useClock(start))}</>
}
function Dialogs({ dialog: d }: { dialog: Dialog }) {
  const r = d.row!
  switch (d.type) {
    case 'search':
      return <Palette />
    case 'edit':
      return <Editor initial={r} base={d.base} />
    case 'details':
      return <Details row={r} base={d.base} />
    case 'view':
      return <View row={r} />
    case 'review':
      return <Review row={r} base={d.base} />
    case 'sprint':
      return <ReviewSprint initial={d.text!} />
    case 'weekly':
      return <WeeklyReview />
    case 'topic':
      return <Topic row={r} base={d.base} />
    case 'timer':
      return <TimerDialog />
    default:
      return <DataDialog dialog={d} />
  }
}
function Palette() {
  const [q, set] = useState('')
  const search = useRef<HTMLInputElement>(null)
  useEffect(() => search.current?.focus(), [])
  const { close, open, rows, topics } = useForge()
  const query = q.trim().toLowerCase()
  const match = (title: string) => title.toLowerCase().includes(query)
  const records: Row[] = []
  for (const row of rows) {
    if (records.length >= 20) break
    if (row.kind !== 'topic' && (!query || match(Object.values(row).join(' ')))) records.push(row)
  }
  for (const topic of topics) {
    if (records.length >= 20) break
    if (!query || match(Object.values(topic).join(' '))) records.push(topic)
  }
  const results = [
    ...routes
      .filter((k) => match(pages[k][0]))
      .map((k) => ({
        title: pages[k][0],
        kind: 'Page',
        click: () => {
          close()
          go(k)
        },
      })),
    ...records.map((r) => ({
      title: r.title,
      kind: r.kind,
      click: () => open(r.kind === 'problem' ? 'details' : r.kind === 'topic' ? 'topic' : 'view', r),
    })),
  ]
  return (
    <Modal title="Search & commands" close={close}>
      <input
        ref={search}
        placeholder="Find a record, topic or page"
        value={q}
        onChange={(e) => set(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== 'Enter' || e.nativeEvent.isComposing) return
          // Do not let Enter also click the newly focused dialog's close button.
          e.preventDefault()
          results[0]?.click()
        }}
      />
      <button className="line" onClick={() => open('edit', create('problem'))}>
        Log problem <kbd>N</kbd>
      </button>
      {results.map((r, i) => (
        <button className="line" key={i} onClick={r.click}>
          {r.title}
          <small>{r.kind}</small>
        </button>
      ))}
    </Modal>
  )
}
const root = createRoot(document.getElementById('root')!)
// A local-only build has no Firebase project. Open IndexedDB without loading the SDK.
if (
  import.meta.env.MODE === 'android' ||
  (import.meta.env.MODE !== 'emulator' && !import.meta.env.VITE_FIREBASE_PROJECT_ID)
)
  root.render(<Root />)
else
  void import('./cloud')
    .then((cloud) => root.render(<Root cloud={cloud} />))
    .catch(() =>
      root.render(
        <div className="empty">
          Couldn’t load your workspace. Reconnect and{' '}
          <button className="textLink" onClick={() => location.reload()}>
            try again
          </button>
          .
        </div>,
      ),
    )
