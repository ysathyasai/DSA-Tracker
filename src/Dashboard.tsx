import { useState } from 'react'
import { AreaChart, Area, XAxis, YAxis, ResponsiveContainer, Tooltip, CartesianGrid } from 'recharts'
import {
  CalendarDays,
  Play,
  Plus,
  CircleCheck,
  Target,
  Flame,
  Clock3,
  ArrowRight,
  BookOpen,
  SquareCode,
  BrainCircuit,
  History,
  NotebookPen,
  ChevronRight,
  CalendarCheck,
  ChartNoAxesCombined,
  Timer,
  Activity as Pulse,
  type LucideIcon,
} from 'lucide-react'
import { day, shift, duration, percent, create, solved, num } from './model'
import { lineup } from './revisionPlan'
import {
  Activity,
  Panel,
  LinkTo,
  Empty,
  Modal,
  useForge,
  Bar,
  Heading,
  Field,
  go,
  type Context,
  useClock,
  clock,
} from './ui'
function Metric({
  icon: Icon,
  label,
  value,
  hint,
  tone,
  click,
}: {
  icon: LucideIcon
  label: string
  value: string | number
  hint: string
  tone: string
  click: () => void
}) {
  return (
    <button className="metric panel" onClick={click}>
      <div>
        <span className={'tile ' + tone}>
          <Icon />
        </span>
        {label}
      </div>
      <strong>{value}</strong>
      <small>{hint}</small>
    </button>
  )
}
function Heatmap() {
  const { data } = useForge()
  const [weeks, setWeeks] = useState(26)
  const [date, inspect] = useState('')
  const today = day()
  const first = shift(today, -(weeks - 1) * 7 - ((new Date().getDay() + 6) % 7))
  const days = Array.from({ length: weeks * 7 }, (_, i) => shift(first, i))
  const selected = data.days.get(date) || []
  return (
    <Panel
      title="Activity"
      className="heatPanel"
      aside={
        <select aria-label="Activity period" value={weeks} onChange={(e) => setWeeks(+e.target.value)}>
          <option value="13">Last 3 months</option>
          <option value="26">Last 6 months</option>
          <option value="52">Last year</option>
        </select>
      }
    >
      <div className="heat">
        <div className="weekdays">
          <span>Mon</span>
          <span>Wed</span>
          <span>Fri</span>
          <span>Sun</span>
        </div>
        <div className="gridWrap">
          <div className="months" style={{ gridTemplateColumns: 'repeat(' + weeks + ',1fr)' }}>
            {days.map((d, i) =>
              i % 7 === 0 &&
              Number(d.slice(-2)) <= 7 &&
              i < (weeks - 1) * 7 &&
              (weeks < 52 || Number(d.slice(5, 7)) % 2 === 0) ? (
                <span key={d} style={{ gridColumn: 1 + i / 7 }}>
                  {new Date(d + 'T12:00').toLocaleDateString('en', { month: 'short' })}
                </span>
              ) : null,
            )}
          </div>
          <div className="squares" style={{ gridTemplateColumns: 'repeat(' + weeks + ',1fr)' }}>
            {days.map((d) => {
              const count = data.days.get(d)?.length || 0
              return (
                <button
                  aria-label={d + ' · ' + count + ' activities'}
                  key={d}
                  title={d + ' · ' + count + ' activities'}
                  disabled={d > today}
                  className={'level' + Math.min(count, 4) + (d === today ? ' today' : '')}
                  onClick={() => inspect(d)}
                />
              )
            })}
          </div>
        </div>
      </div>
      <div className="legend">
        <small>{days.filter((d) => data.days.has(d)).length} active days</small>
        <div>
          Less{' '}
          {[0, 1, 2, 3, 4].map((i) => (
            <i key={i} className={'level' + i} />
          ))}{' '}
          More
        </div>
      </div>
      {date && (
        <Modal title={new Date(date + 'T12:00').toDateString()} close={() => inspect('')}>
          <p>
            {selected.filter(solved).length} accepted ·{' '}
            {selected.filter((r) => r.kind === 'attempt').length} attempts ·{' '}
            {duration(data.minutes(date, date))} · {selected.filter((r) => r.kind === 'revision').length}{' '}
            revisions · {selected.filter((r) => r.kind === 'contest').length} contests
          </p>
          <Activity rows={selected} />
        </Modal>
      )}
    </Panel>
  )
}
export function plan(ctx: Context) {
  const { data, topics, scores, settings, open } = ctx
  const recovery = !!data.last && data.last < shift(day(), -2)
  const budget = num(settings.budget)
  let left = Math.max(0, Math.min(budget, recovery ? 90 : budget) - data.minutes(day()))
  const tasks: { title: string; minutes: number; Icon: LucideIcon; tone: string; click: () => void }[] =
    []
  function add(title: string, mins: number, Icon: LucideIcon, tone: string, click: () => void) {
    if (left < 1) return
    const minutes = Math.min(mins, left)
    tasks.push({ title, minutes, Icon, tone, click })
    left -= minutes
  }
  const weak = topics
    .filter((t) => t.skip !== 'Yes' && (scores[t.title].active || t.weak))
    .sort((a, b) => scores[a.title].score - scores[b.title].score)[0]
  const next = topics.find((t) => t.skip !== 'Yes' && t.complete !== 'Yes')
  const failed = data.problems.find(
    (p) => ['Stuck', 'Attempted'].includes(p.status) && !data.due.includes(p),
  )
  const ready = ctx.forecast.week[0].items.filter((i) => ctx.map.get(i.problem.id)?.length === 1)
  for (const { problem: p, minutes } of lineup(ready, left, 'All due', '').chosen.slice(0, 3))
    add('Revise ' + p.title, minutes, History, 'orange', () => open('review', p))
  if (failed) add('Retry ' + failed.title, 30, SquareCode, 'blue', () => open('details', failed))
  if (weak)
    add('Practice ' + (weak.weak?.split(',')[0] || weak.title), 30, Target, 'pink', () =>
      open('topic', weak),
    )
  if (next)
    add(
      'Solve a new problem',
      Math.max(25, Math.min(60, Math.floor(left * 0.45))),
      SquareCode,
      'lime',
      () => open('topic', next),
    )
  add('Pattern recognition', 20, BrainCircuit, 'purple', () => go('lab'))
  if (next)
    add('Review ' + next.title, Math.min(45, Math.max(15, left - 15)), BookOpen, 'blue', () =>
      open('topic', next),
    )
  add('Write study notes', 15, NotebookPen, 'orange', () => open('edit', create('note')))
  return { tasks, recovery, budget }
}
function Plan({ short = false }) {
  const ctx = useForge()
  const { tasks, recovery, budget } = plan(ctx)
  const actual = ctx.data.minutes(day())
  return (
    <Panel
      title="Today’s plan"
      className="plan"
      aside={
        short ? (
          <LinkTo page="planner">Open planner</LinkTo>
        ) : (
          <button className="subtle" onClick={() => ctx.open('edit', ctx.settings)}>
            Edit goals
          </button>
        )
      }
    >
      <div className="planMeta">
        <span>Daily goal</span>
        <span>
          <b>{Math.round(actual)}</b> / {budget} min
        </span>
      </div>
      <Bar value={percent(actual, budget)} />
      {recovery && <small>Recovery day · Up to 90 minutes to ease back in</small>}
      {tasks.length ? (
        tasks.slice(0, short ? 3 : tasks.length).map(({ Icon, title, minutes, tone, click }) => (
          <button className="task" key={title} onClick={click}>
            <span className={'tile ' + tone}>
              <Icon />
            </span>
            <b>{title}</b>
            <small>{minutes} min</small>
            <ChevronRight />
          </button>
        ))
      ) : (
        <p>Daily target reached. Review your session notes below.</p>
      )}
    </Panel>
  )
}
function Weekly() {
  const { data, open } = useForge()
  const [range, set] = useState(7)
  const days = Array.from({ length: range }, (_, i) => shift(day(), i - range + 1))
  const start = days[0]
  return (
    <Panel
      title="Study time"
      aside={
        <select aria-label="Comparison period" value={range} onChange={(e) => set(+e.target.value)}>
          <option value="7">Weekly</option>
          <option value="30">Monthly</option>
        </select>
      }
    >
      <p>
        {duration(data.minutes(start))} this period ·{' '}
        {duration(data.minutes(shift(start, -range), shift(start, -1)))} previous
      </p>
      <div className="chart">
        <ResponsiveContainer>
          <AreaChart
            data={days.map((d) => ({
              name: new Date(d + 'T12:00').toLocaleDateString(
                'en',
                range === 7 ? { weekday: 'short' } : { month: 'short', day: 'numeric' },
              ),
              minutes: data.minutes(d, d),
            }))}
          >
            <CartesianGrid stroke="var(--line)" vertical={false} />
            <XAxis dataKey="name" axisLine={false} tickLine={false} minTickGap={20} />
            <YAxis
              width={32}
              axisLine={false}
              tickLine={false}
              domain={[0, 'auto']}
              allowDecimals={false}
            />
            <Tooltip contentStyle={{ background: 'var(--surface)', border: '1px solid var(--line)' }} />
            <Area
              type="monotone"
              dataKey="minutes"
              fill="var(--accent)"
              stroke="var(--accent)"
              fillOpacity={0.12}
              strokeWidth={2}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <button className="textLink" onClick={() => open('weekly')}>
        Weekly review <ChevronRight />
      </button>
    </Panel>
  )
}
export function Dashboard() {
  const { data, settings, rows, topics, scores, open } = useForge()
  const contests = rows.filter((r) => r.kind === 'contest')
  const ranked = topics
    .filter((t) => t.skip !== 'Yes')
    .sort(
      (a, b) =>
        Number(scores[b.title].active) - Number(scores[a.title].active) ||
        scores[a.title].score - scores[b.title].score,
    )
  const latest = contests.sort((a, b) => b.date.localeCompare(a.date))[0]
  return (
    <>
      <section className="hero">
        <div className="date">
          <CalendarDays />
          {new Date().toLocaleDateString('en-US', {
            weekday: 'long',
            month: 'long',
            day: 'numeric',
            year: 'numeric',
          })}
        </div>
        <h1>
          Welcome back, {settings.name.split(' ')[0]}
          <strong>.</strong>
        </h1>
        <p>Don’t count problems. Build mastery.</p>
        <div className="actions">
          <button className="primary" onClick={() => open('edit', create('problem'))}>
            <Plus />
            Log problem
          </button>
          <button className="secondary" onClick={() => open('timer')}>
            <Play />
            Focus timer
          </button>
        </div>
      </section>
      <div className="metrics">
        <Metric
          label="Problems solved"
          value={data.wins.length}
          hint={data.independent + ' independent · ' + data.assisted + ' assisted'}
          icon={CircleCheck}
          tone="lime"
          click={() => go('problems')}
        />
        <Metric
          label="Independence"
          value={data.independence + '%'}
          hint={data.independent + ' of ' + data.wins.length + ' solved without help'}
          icon={Target}
          tone="purple"
          click={() => go('problems')}
        />
        <Metric
          label="Current streak"
          value={data.streak + (data.streak === 1 ? ' day' : ' days')}
          hint={'Longest streak · ' + data.longest + ' days'}
          icon={Flame}
          tone="orange"
          click={() => go('planner')}
        />
        <Metric
          label="Study time"
          value={duration(data.minutes())}
          hint={duration(data.minutes(shift(day(), -6))) + ' this week'}
          icon={Clock3}
          tone="blue"
          click={() => go('planner')}
        />
      </div>
      <div className="dashGrid">
        <Heatmap />
        <Plan short />
      </div>
      <div className="dashGrid">
        <Panel title="Topic mastery" aside={<LinkTo page="roadmap">Roadmap</LinkTo>}>
          {ranked.slice(0, 5).map((t) => (
            <button className="score" key={t.id} onClick={() => open('topic', t)}>
              <span>{t.title}</span>
              <Bar value={scores[t.title].score} />
              <small>{scores[t.title].score}%</small>
            </button>
          ))}
          <small>Weakest practiced topics appear first.</small>
        </Panel>
        <Panel title="Revision queue" aside={<LinkTo page="revisions" />}>
          <h1>{data.due.length} due</h1>
          {data.due.slice(0, 3).map((p) => (
            <button className="line" key={p.id} onClick={() => open('review', p)}>
              {p.title}
              <ArrowRight />
            </button>
          ))}
          {!data.due.length && (
            <p>
              {data.problems.some((p) => p.next)
                ? 'All caught up for today.'
                : 'Your next review is scheduled when you log a solve.'}
            </p>
          )}
          <p>Recall retention · {data.recall}%</p>
          <p>Pattern accuracy · {data.patterns}%</p>
        </Panel>
      </div>
      <div className="dashGrid">
        <Weekly />
        <Panel title="Recent activity">
          <Activity rows={data.activity.slice(0, 4)} />
          {!data.activity.length && (
            <Empty
              title="No activity yet"
              text="Your attempts, reviews and sessions will appear here."
            />
          )}
        </Panel>
      </div>
      <div className="two">
        <Panel title="Interview preparation" icon={ChartNoAxesCombined}>
          <p>
            {data.wins.length - data.independent - data.assisted} accepted with unknown assistance ·{' '}
            {data.activity.filter((r) => ['attempt', 'problem'].includes(r.kind) && !solved(r)).length}{' '}
            unsolved attempts
          </p>
          <p>
            {data.wins.filter((p) => p.time && p.space).length} solutions with complexity analysis ·{' '}
            {Object.values(scores).filter((s) => s.score >= 80).length} topics mastered
          </p>
        </Panel>
        <Panel title="Contest readiness" icon={Pulse} aside={<LinkTo page="contests" />}>
          <p>
            {latest
              ? latest.title +
                ' · ' +
                (latest.solved || '—') +
                ' solved · ' +
                (latest.missed || '—') +
                ' missed easy'
              : 'Record a contest to assess question selection and time management.'}
          </p>
          <LinkTo page="mocks">Practise a timed round</LinkTo>
        </Panel>
      </div>
    </>
  )
}
export function Planner() {
  const { data, settings, open } = useForge()
  return (
    <>
      <Heading title="Daily planner" description={day()}>
        <button className="secondary" onClick={() => open('edit', create('session'))}>
          <Plus />
          Log session
        </button>
        <button className="primary" onClick={() => open('timer')}>
          <Timer />
          Focus timer
        </button>
      </Heading>
      <div className="two">
        <Plan />
        <Panel title="Weekly target" icon={CalendarCheck}>
          <h1>
            {data.minutes(shift(day(), -6))} / {settings.weekly} min
          </h1>
          <Bar value={percent(data.minutes(shift(day(), -6)), num(settings.weekly))} />
          <p>Rolling seven days. Record time once, either on your attempt or as a separate session.</p>
          <LinkTo page="revisions">See the revision forecast</LinkTo>
        </Panel>
      </div>
      <Weekly />
      <Panel title="Study history">
        <Activity rows={data.activity} />
        {!data.activity.length && <p>Start a timer or log your first session.</p>}
      </Panel>
    </>
  )
}
export function TimerDialog() {
  const { timer, setTimer, save, close, data } = useForge()
  const sec = useClock(timer)
  const [title, set] = useState('Deep work')
  const [id, link] = useState('')
  const p = data.problems.find((p) => p.id === id)
  return (
    <Modal title="Focus timer" close={close}>
      <div className="bigClock">{clock(sec)}</div>
      <Field label="Session name" value={title} set={set} />
      <label>
        Related problem
        <select value={id} onChange={(e) => link(e.target.value)}>
          <option value="">General study</option>
          {data.problems.map((p) => (
            <option key={p.id} value={p.id}>
              {p.title}
            </option>
          ))}
        </select>
      </label>
      <div className="actions end">
        {timer ? (
          <button
            className="primary"
            onClick={async () => {
              if (
                await save([
                  {
                    value: create('session', {
                      id: 'timer-' + timer,
                      title: title || 'Deep work',
                      problem: id,
                      topic: p?.topic || '',
                      minutes: String(Math.max(1, Math.round(sec / 60))),
                    }),
                  },
                ])
              ) {
                setTimer(0)
                close()
              }
            }}
          >
            Finish & save
          </button>
        ) : (
          <button className="primary" onClick={() => setTimer(Date.now())}>
            <Play />
            Start focus
          </button>
        )}
      </div>
    </Modal>
  )
}
