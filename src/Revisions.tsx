import { PagedList } from './PagedList'
import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { CalendarDays, CalendarPlus, ChevronRight, History, Play, Timer, RotateCcw } from 'lucide-react'
import { duration } from './model'
import { Activity, Heading, LinkTo, Modal, Panel, useForge } from './ui'
import {
  buildSprint,
  calendar,
  lineup,
  sprintKey,
  storeSprint,
  type ForecastDay,
  type Scheduled,
  type Sprint,
} from './revisionPlan'
import { download } from './transfer'
import './revisions.css'

function CalendarDialog({ week, close }: { week: ForecastDay[]; close: () => void }) {
  const { db } = useForge()
  const [titles, include] = useState(false)
  const days = week.filter((d) => d.items.length)
  return (
    <Modal title="Export revision calendar" close={close}>
      <p>
        Import this .ics file into your calendar for one all-day event per study day. Today includes
        overdue problems. Events leave your availability free.
      </p>
      {days.map((d) => (
        <div className="line" key={d.date}>
          <b>{d.date}</b>
          <span>
            {d.items.length} due · ~{duration(d.minutes)}
          </span>
        </div>
      ))}
      <label className="check">
        <input type="checkbox" checked={titles} onChange={(e) => include(e.target.checked)} />
        Include problem titles
      </label>
      <p>
        Only counts and estimates are included by default. This is a snapshot. Future changes in Forge
        won’t update imported events.
      </p>
      <div className="actions end">
        <button
          className="primary"
          disabled={!days.length}
          onClick={async () => {
            if (await download(calendar(week, db.account, titles), 'ics')) close()
          }}
        >
          Download .ics
        </button>
      </div>
    </Modal>
  )
}

function SessionSetup({ due, fallback }: { due: Scheduled[]; fallback: number }) {
  const { db, open, map, notify, timer } = useForge()
  const draft = useLiveQuery(async () => (await db.meta.get(sprintKey))?.value ?? null, [db])
  const [time, setTime] = useState('30')
  const [focus, choose] = useState('All due')
  const [topic, filter] = useState('')
  const [busy, wait] = useState(false)
  const allowed = due.filter((item) => map.get(item.problem.id)?.length === 1)
  const topics = [...new Set(allowed.map((item) => item.problem.topic).filter(Boolean))].sort()
  const valid = Number.isInteger(+time) && +time >= 1 && +time <= 180
  const plan = lineup(allowed, valid ? +time : 0, focus, topic)
  const saved: Sprint | null = draft ? JSON.parse(draft) : null
  async function start() {
    if (busy || !valid || !plan.chosen.length) return
    wait(true)
    try {
      const session = buildSprint(plan.chosen, map, +time)
      await storeSprint(db, null, session)
      open('sprint', undefined, JSON.stringify(session))
    } catch (e) {
      notify(String(e))
    } finally {
      wait(false)
    }
  }
  async function discard() {
    if (
      !saved ||
      !confirm(
        'Discard the remaining session and its draft? Completed reviews and their dates will stay saved.',
      )
    )
      return
    wait(true)
    try {
      await storeSprint(db, saved, null)
    } catch (e) {
      notify(String(e))
    } finally {
      wait(false)
    }
  }
  return (
    <Panel title="Guided review" icon={Timer} className="sessionSetup">
      {saved && draft ? (
        <>
          <h3>
            {saved.done.length} of {saved.items.length} finished
          </h3>
          <p>Continue with {saved.items[saved.done.length].title}. Your draft is on this device.</p>
          <div className="actions">
            <button className="primary" disabled={busy} onClick={() => open('sprint', undefined, draft)}>
              <Play />
              Resume session
            </button>
            <button className="subtle" disabled={busy} onClick={discard}>
              Discard session
            </button>
          </div>
        </>
      ) : due.length ? (
        <>
          <div className="sessionInputs">
            <label>
              Minutes
              <input
                value={time}
                type="number"
                min="1"
                max="180"
                onChange={(e) => setTime(e.target.value)}
              />
            </label>
            <label>
              Focus
              <select value={focus} onChange={(e) => choose(e.target.value)}>
                <option>All due</option>
                <option>Assisted</option>
                <option>Difficult recall</option>
              </select>
            </label>
            <label>
              Topic
              <select value={topic} onChange={(e) => filter(e.target.value)}>
                <option value="">All topics</option>
                {topics.map((t) => (
                  <option key={t}>{t}</option>
                ))}
                {topic && !topics.includes(topic) && <option>{topic}</option>}
              </select>
            </label>
          </div>
          {focus === 'Difficult recall' && <small>Includes problems last rated Again or Hard.</small>}
          {!valid ? (
            <p role="alert">Choose a whole number of minutes from 1 to 180.</p>
          ) : plan.chosen.length ? (
            <p>
              <b>
                {plan.chosen.length} of {due.length} due
              </b>{' '}
              · About {plan.minutes} min, oldest first among those that fit.
            </p>
          ) : (
            <p>No reviews fit. Try more time or a different filter.</p>
          )}
          {allowed.length !== due.length && (
            <small>Conflicting records are excluded until resolved in Settings.</small>
          )}
          <button
            className="primary"
            disabled={busy || draft === undefined || !plan.chosen.length}
            onClick={start}
          >
            <Play />
            Start session
          </button>
          {timer > 0 && (
            <p className="orange">
              The focus timer is running. Stop it to avoid counting study time twice.
            </p>
          )}
        </>
      ) : (
        <>
          <h3>Nothing due today</h3>
          <p>Log a solution to schedule recall. You can also open any upcoming review early.</p>
          <LinkTo page="problems">Open problems</LinkTo>
        </>
      )}
      <details>
        <summary>How we estimate your time</summary>
        <p>
          Each problem uses the median of its five most recent timed reviews. New problems use the median
          of your last 15 timed reviews, or 10 minutes when you have no history. Your current fallback is{' '}
          {fallback} min.
        </p>
        <p>
          The time budget is a guide. Rate a problem to save your work and update its date. Skipping
          leaves the date unchanged.
        </p>
      </details>
    </Panel>
  )
}
function ReviewList({ items, label }: { items: Scheduled[]; label: string }) {
  const { open } = useForge()
  return items.length ? (
    <PagedList items={items} label={label}>
      {({ problem: p, minutes, lastGrade }) => (
        <button key={p.id} className="line" onClick={() => open('review', p)}>
          <div>
            <b>{p.title}</b>
            <small>
              {[p.topic, p.next, lastGrade ? 'Last rated ' + lastGrade : ''].filter(Boolean).join(' · ')}
            </small>
          </div>
          <span>
            ~{minutes} min <ChevronRight />
          </span>
        </button>
      )}
    </PagedList>
  ) : (
    <p>No reviews scheduled for this day.</p>
  )
}

export function Revisions() {
  const { data, forecast } = useForge()
  const { week, all, overdue, fallback } = forecast
  const [active, select] = useState(0)
  const [exporting, show] = useState(false)
  const max = Math.max(1, ...week.map((d) => d.minutes))
  const chosen = week[active]
  const count = week.reduce((n, d) => n + d.items.length, 0)
  const future = all.filter(({ problem: p }) => p.next > week[0].date)
  return (
    <>
      <Heading
        title="Revisions"
        description={
          data.due.length +
          ' due now · ' +
          overdue +
          ' overdue' +
          (data.revisions.length ? ' · ' + data.recall + '% successful recall' : '')
        }
      >
        <button className="secondary" disabled={!count} onClick={() => show(true)}>
          <CalendarPlus />
          Export calendar
        </button>
      </Heading>
      <div className="revisionTop">
        <Panel title="Next seven days" icon={CalendarDays} className="forecast">
          <div className="forecastTotals">
            <strong>{duration(week.reduce((n, d) => n + d.minutes, 0))}</strong>
            <span>estimated · {count} scheduled</span>
          </div>
          <div className="forecastDays">
            {week.map((d, i) => {
              const date = new Date(d.date + 'T12:00')
              return (
                <button
                  key={d.date}
                  aria-pressed={active === i}
                  aria-label={d.date + ' · ' + d.items.length + ' due · ' + d.minutes + ' min'}
                  onClick={() => select(i)}
                >
                  <b>{d.items.length}</b>
                  <span className="forecastBar">
                    <i style={{ height: (100 * d.minutes) / max + '%' }} />
                  </span>
                  <small>{i ? date.toLocaleDateString('en', { weekday: 'short' }) : 'Today'}</small>
                  <b>{date.getDate()}</b>
                </button>
              )
            })}
          </div>
          <small>Today includes overdue reviews. Select a day to see the problems below.</small>
        </Panel>
        <SessionSetup due={week[0].items} fallback={fallback} />
      </div>
      <Panel
        title={active ? chosen.date : 'Due now'}
        icon={RotateCcw}
        aside={
          <small>
            {chosen.items.length} due · ~{duration(chosen.minutes)}
          </small>
        }
      >
        <ReviewList key={chosen.date} items={chosen.items} label="scheduled reviews" />
      </Panel>
      {!active && future.length > 0 && (
        <Panel title="Upcoming" aside={<small>{future.length} scheduled</small>}>
          <ReviewList items={future} label="upcoming reviews" />
        </Panel>
      )}
      <Panel title="Revision history" icon={History}>
        <Activity rows={data.revisions} />
        {!data.revisions.length && <p>Your recall ratings and notes will appear here.</p>}
      </Panel>
      {exporting && <CalendarDialog week={week} close={() => show(false)} />}
    </>
  )
}
