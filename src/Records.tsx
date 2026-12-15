import { useState, type FormEvent } from 'react'
import { Plus, ChevronRight, Trash2, History, Pen, Clock3, FileUp } from 'lucide-react'
import { LineChart, Line, CartesianGrid, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts'
import { type Change, type Edit } from './database'
import { readRound } from './rounds'
import { RoundReview } from './RoundReview'
import {
  create,
  day,
  levels,
  platforms,
  reasons,
  feedback,
  grades,
  review,
  outcomes,
  problemId,
  matches,
  prepare,
  type Row,
  weights,
} from './model'
import {
  Modal,
  useForge,
  Heading,
  Panel,
  Empty,
  Field,
  Code,
  External,
  Activity,
  clock,
  useClock,
  LinkTo,
} from './ui'

const questions = [
  'Did I read all questions before coding?',
  'Did I identify the easiest questions?',
  'Which problems could I have solved?',
  'Why did I miss those questions?',
  'Did I spend too much time on one problem?',
  'Did I dry-run my code?',
  'Did I test edge cases?',
  'What should I practice next?',
]
const labels: Record<string, string> = {
  problem: 'Problem',
  contest: 'Contest',
  note: 'Note',
  topic: 'Topic',
  attempt: 'Attempt',
  mistake: 'Mistake',
  settings: 'Preferences',
  session: 'Study session',
}
const contestFields: Record<string, string> = {
  rank: 'Rank',
  percentile: 'Percentile',
  score: 'Score',
  maximum: 'Maximum score',
  participants: 'Participants',
  attempted: 'Problems attempted',
  solved: 'Problems solved',
  wrong: 'Wrong submissions',
  missed: 'Unsolved easy problems',
  lost: 'Recoverable points lost',
  wasted: 'Unproductive minutes',
}
export function Editor({ initial, base }: { initial: Row; base?: Change[] }) {
  const { close, save, topics, data, open, notify, map, rows } = useForge()
  const kind = initial.kind
  const problem = kind === 'problem',
    attempt = kind === 'attempt',
    contest = kind === 'contest'
  const existing = !!base
  const mock = contest && !!initial.round && !!readRound(initial.round)
  const [parent] = useState(() => map.get(initial.problem))

  const [r, set] = useState<Row>(() => ({
    ...(problem || attempt
      ? { difficulty: 'Easy', status: 'Attempted', platform: 'LeetCode', viewed: 'No', confidence: '3' }
      : {}),
    ...(contest ? { platform: 'College assessment' } : {}),
    ...initial,
  }))
  const [error, fail] = useState('')
  const [busy, wait] = useState(false)
  const update = (k: string, v: string) => set((prev) => ({ ...prev, [k]: v }))
  function field(
    k: string,
    label: string,
    type: string | string[] = 'text',
    required = false,
    full = false,
  ) {
    return (
      <Field
        key={k}
        label={label}
        type={typeof type === 'string' ? type : 'text'}
        options={Array.isArray(type) ? type : undefined}
        full={full}
        value={r[k]}
        set={(v) => update(k, v)}
        required={required}
        min={
          ['weekly', 'budget', 'minutes'].includes(k) && kind !== 'problem' && kind !== 'attempt' ? 1 : 0
        }
        max={k === 'budget' ? 1440 : k === 'percentile' ? 100 : undefined}
      />
    )
  }
  const pickProblem = (
    <label>
      Problem
      <select
        value={r.problem || ''}
        onChange={(e) => {
          const p = data.problems.find((p) => p.id === e.target.value)
          set({ ...r, problem: p?.id || '', topic: p?.topic || '', title: p?.title || '' })
        }}
      >
        <option value="">Other</option>
        {data.problems.map((p) => (
          <option key={p.id} value={p.id}>
            {p.title}
          </option>
        ))}
      </select>
    </label>
  )
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    if (!r.title.trim()) return fail('Enter a name.')
    if (r.url && !/^https?:\/\//i.test(r.url))
      return fail('Use a web URL beginning with https:// or http://.')
    if (kind === 'topic' && topics.some((t) => t.id !== r.id && t.title === r.title))
      return fail('That topic already exists.')
    if (problem && !existing && map.has(problemId(r)))
      return fail('Already recorded. Open the problem or restore it from Recovery.')
    if (problem && data.problems.some((p) => p.id !== r.id && matches(r, p)))
      return fail('Already tracked. Open the problem to add another attempt.')
    if (kind === 'settings' && !r.name.trim()) return fail('Enter a profile name.')
    if (contest && r.solved && r.attempted && +r.solved > +r.attempted)
      return fail('Solved count exceeds attempts.')
    if (
      existing &&
      map.get(initial.id)?.[0].op !== base?.[0].op &&
      !confirm('A newer version arrived. Save your edits as a separate version for comparison?')
    )
      return
    if (
      problem &&
      existing &&
      initial.title !== r.title &&
      !confirm('Rename this problem? Previous names remain in its version history.')
    )
      return
    const edits: Edit[] = []
    const value = problem || attempt ? prepare(r) : r
    if (problem && !existing) value.id = problemId(r)
    if (attempt) {
      const p = parent?.[0]?.value
      if (!p || !parent || parent.length > 1) return fail('The problem is no longer available.')
      const { id: _id, kind: _kind, problem: _problem, ...fields } = value
      edits.push({
        value: {
          ...p,
          ...fields,
          id: p.id,
          kind: 'problem',
          date: p.date,
          assistance: fields.assistance || p.assistance || '',
          next: fields.next || p.next || '',
        },
        base: parent,
      })
    }
    edits.push({ value, base: base || [] })
    if (
      problem &&
      (!existing ||
        (initial.status === 'Not started' &&
          !rows.some((x) => x.kind === 'attempt' && x.problem === r.id))) &&
      r.status !== 'Not started'
    )
      edits.push({ value: { ...value, kind: 'attempt', id: crypto.randomUUID(), problem: value.id } })
    if ((attempt || problem) && r.category && (!existing || r.category !== initial.category))
      edits.push({
        value: create('mistake', {
          problem: r.problem || value.id,
          title: r.title,
          date: r.date,
          category: r.category,
          topic: r.topic,
          wrong: r.lessons || '',
          correct: r.approach || '',
        }),
      })
    wait(true)
    if (await save(edits)) {
      close()
      if (value.status !== r.status) notify('Saved as assisted because help was recorded.')
    } else fail('Could not save. Check for duplicates or unresolved conflicts.')
    wait(false)
  }
  return (
    <Modal
      wide
      title={
        kind === 'settings'
          ? 'Preferences'
          : (existing ? 'Edit ' : attempt ? 'New ' : 'Log ') + labels[kind].toLowerCase()
      }
      close={close}
    >
      <form onSubmit={submit}>
        <div className="fields">
          {kind === 'settings' ? (
            <>
              {field('name', 'Display name', 'text', true)}
              {field('theme', 'Theme', ['Dark', 'Light'])}
              {field('budget', 'Daily target (min)', 'number', true)}
              {field('weekly', 'Weekly target (min)', 'number', true)}
              <h3 className="span">Mastery weights</h3>
              {Object.entries(weights).map(([k, v]) => (
                <Field
                  key={k}
                  label={k}
                  value={r[k] ?? String(v)}
                  type="number"
                  set={(s) => update(k, s)}
                  required
                />
              ))}
            </>
          ) : (
            <>
              {['mistake', 'session'].includes(kind) && pickProblem}
              {attempt ? (
                <h3 className="span">{r.title}</h3>
              ) : (
                field(
                  'title',
                  problem
                    ? 'Problem name'
                    : kind === 'mistake'
                      ? 'Problem name'
                      : labels[kind] + ' name',
                  'text',
                  true,
                  problem || contest,
                )
              )}
              {!['topic'].includes(kind) && field('date', 'Date', 'date', true)}
              {(problem || (contest && !mock)) && field('platform', 'Platform', platforms, true)}
              {problem && (
                <>
                  {field('url', 'Problem URL', 'url')}
                  {field('external', 'External problem ID')}
                  {field('difficulty', 'Difficulty', levels, true)}
                  {field(
                    'topic',
                    'Topic',
                    topics.map((t) => t.title),
                  )}
                  {field('tags', 'Tags (comma separated)', 'text', false, true)}
                  {field('statement', 'Problem statement', 'textarea')}
                </>
              )}
              {(problem || attempt) && (
                <>
                  {field('status', 'Outcome', outcomes, true)}
                  {(!existing || initial.status === 'Not started' || attempt) &&
                    field('minutes', 'Time taken (min)', 'number')}
                  {field('hints', 'Hints used', 'number')}
                  {field('viewed', 'Viewed solution?', ['No', 'Yes'])}
                  {field('confidence', 'Confidence (1–5)', ['1', '2', '3', '4', '5'])}
                  {field('next', 'Next revision', 'date')}
                  {field('category', 'Mistake category', ['', ...reasons])}
                  {field('approach', 'Optimal approach', 'textarea')}
                  {field('code', 'C++ solution', 'code')}
                  {field('time', 'Time complexity')}
                  {field('space', 'Space complexity')}
                  {field('lessons', 'Lessons learned', 'textarea')}
                </>
              )}
              {kind === 'mistake' && (
                <>
                  {field('category', 'Category', reasons, true)}
                  {field('wrong', 'What went wrong', 'textarea')}
                  {field('cause', 'Root cause', 'textarea')}
                  {field('correct', 'Correct approach', 'textarea')}
                  {field('avoid', 'How to avoid repeating it', 'textarea')}
                </>
              )}
              {contest && (
                <>
                  {mock ? (
                    <p className="span">
                      The round keeps your original results and timings. Add your reflections below.
                    </p>
                  ) : (
                    <>
                      {Object.entries(contestFields).map(([k, v]) => field(k, v, 'number'))}
                      {field('minutes', 'Contest duration (min)', 'number')}
                      {field('perProblem', 'Time per problem', 'textarea')}
                    </>
                  )}
                  {field('mistakes', 'Mistakes', 'textarea')}
                  <h3 className="span">Post-contest analysis</h3>
                  {questions.map((q, i) => field('question' + i, q, 'textarea'))}
                  {field('notes', 'Post-contest notes', 'textarea')}
                </>
              )}
              {kind === 'session' && (
                <>
                  {field('minutes', 'Minutes', 'number', true)}
                  {field('notes', 'Session notes', 'textarea')}
                </>
              )}
              {kind === 'note' && (
                <>
                  {field('category', 'Category')}
                  {field(
                    'topic',
                    'Topic',
                    topics.map((t) => t.title),
                  )}
                  {field('code', 'C++ template', 'code')}
                  {field('notes', 'Personal notes', 'textarea')}
                </>
              )}
              {kind === 'topic' && (
                <>
                  {field('objective', 'Learning objective')}
                  {field('prerequisites', 'Prerequisites')}
                  {field('concepts', 'Concepts and patterns (comma separated)', 'textarea')}
                  {field('code', 'C++ template', 'code')}
                  {field('functions', 'C++ STL functions')}
                  {field('cost', 'Time / space complexity')}
                  {field('pitfalls', 'Mistakes and edge cases', 'textarea')}
                  {field('links', 'LeetCode slugs in difficulty order', 'textarea')}
                  {field('requirements', 'Mastery requirements', 'textarea')}
                  {field('notes', 'Personal notes', 'textarea')}
                </>
              )}
            </>
          )}
        </div>
        {error && <p role="alert">{error}</p>}
        <div className="actions end">
          {existing && kind !== 'settings' && (
            <button
              className="danger"
              type="button"
              disabled={map.get(initial.id)?.[0].op !== base?.[0].op}
              onClick={() => open('delete', initial)}
            >
              <Trash2 />
              Delete
            </button>
          )}
          <button type="button" className="secondary" onClick={close}>
            Cancel
          </button>
          <button disabled={busy} className="primary">
            Save {labels[kind].toLowerCase()}
          </button>
        </div>
      </form>
    </Modal>
  )
}

export function Problems() {
  const { data, open, topics, save } = useForge()
  const [search, find] = useState(''),
    [filter, set] = useState<Record<string, string>>({})
  const [ids, select] = useState<string[]>([])
  const [tag, tagSet] = useState('')
  const filtered = data.problems
    .filter(
      (r) =>
        [r.title, r.external, r.platform, r.tags, r.topic]
          .join(' ')
          .toLowerCase()
          .includes(search.toLowerCase()) &&
        Object.entries(filter).every(([k, v]) => !v || k === 'sort' || r[k] === v),
    )
    .sort((a, b) =>
      filter.sort === 'Name'
        ? a.title.localeCompare(b.title)
        : filter.sort === 'Revision'
          ? (a.next || 'z').localeCompare(b.next || 'z')
          : b.date.localeCompare(a.date),
    )
  async function bulk() {
    if (!confirm('Add “' + tag + '” to ' + ids.length + ' problems? Previous versions stay in history.'))
      return
    if (
      await save(
        data.problems
          .filter((r) => ids.includes(r.id))
          .map((r) => ({ value: { ...r, tags: [r.tags, tag].filter(Boolean).join(', ') } })),
      )
    )
      select([])
  }
  return (
    <>
      <Heading
        title="Problems"
        description={
          data.wins.length +
          ' solved · ' +
          data.independent +
          ' independent · ' +
          data.assisted +
          ' assisted · ' +
          (data.wins.length - data.independent - data.assisted) +
          ' unknown'
        }
      >
        <button className="secondary" onClick={() => open('import')}>
          <FileUp />
          Import
        </button>
        <button className="primary" onClick={() => open('edit', create('problem'))}>
          <Plus />
          Log problem
        </button>
      </Heading>
      <Panel>
        <div className="filters">
          <input
            aria-label="Search problems"
            placeholder="Search titles, IDs, tags…"
            value={search}
            onChange={(e) => find(e.target.value)}
          />
          {Object.entries({
            topic: topics.map((t) => t.title),
            status: outcomes,
            difficulty: levels,
            sort: ['Name', 'Revision'],
          }).map(([key, options]) => (
            <select
              key={key}
              aria-label={key}
              value={filter[key] || ''}
              onChange={(e) => set({ ...filter, [key]: e.target.value })}
            >
              <option value="">
                {key === 'sort'
                  ? 'Newest'
                  : key === 'topic'
                    ? 'All topics'
                    : key === 'status'
                      ? 'All outcomes'
                      : 'Difficulty'}
              </option>
              {options.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          ))}
        </div>
        {!!ids.length && (
          <div className="actions">
            <input
              placeholder="Tag selected problems"
              value={tag}
              onChange={(e) => tagSet(e.target.value)}
            />
            <button className="secondary" disabled={!tag.trim()} onClick={bulk}>
              Tag {ids.length} problems
            </button>
          </div>
        )}
        {filtered.map((p) => (
          <div className="problemLine" key={p.id}>
            <input
              type="checkbox"
              aria-label={'Select ' + p.title}
              checked={ids.includes(p.id)}
              onChange={() =>
                select(ids.includes(p.id) ? ids.filter((id) => id !== p.id) : [...ids, p.id])
              }
            />
            <button className="line" onClick={() => open('details', p)}>
              <div>
                <b>{p.title}</b>
                <small>{[p.platform, p.topic, p.date, p.tags].filter(Boolean).join(' · ')}</small>
              </div>
              <span className={'chip ' + p.difficulty}>{p.difficulty}</span>
              <span>{p.status}</span>
              <ChevronRight />
            </button>
          </div>
        ))}
        {!filtered.length && (
          <Empty
            title={data.problems.length ? 'No matching problems' : 'Start your problem library'}
            text="Record an attempt or select a practice problem from the roadmap."
            action="Log problem"
            click={() => open('edit', create('problem'))}
          />
        )}
      </Panel>
    </>
  )
}
export function Details({ row: p, base }: { row: Row; base?: Change[] }) {
  const { rows, open, close, map } = useForge()
  const stale = map.get(p.id)?.[0]?.op !== base?.[0]?.op
  if (stale)
    return (
      <Modal title={p.title} close={close}>
        <p>This record changed on another device. Reopen it to see the current version.</p>
      </Modal>
    )
  const history = rows.filter((r) => r.problem === p.id)
  const solutions = history.filter((r) => r.code)
  return (
    <Modal wide title={p.title} close={close}>
      <div className="actions">
        <External url={p.url} />
        {p.platform} · {p.difficulty} · {p.topic}
      </div>
      <p>
        {p.status} · {p.assistance || 'Unsolved'} · Next revision {p.next || 'unscheduled'}
      </p>
      <div className="actions">
        <button
          className="primary"
          onClick={() =>
            open(
              'edit',
              create('attempt', {
                problem: p.id,
                title: p.title,
                platform: p.platform,
                difficulty: p.difficulty,
                topic: p.topic || '',
              }),
            )
          }
        >
          <Plus />
          New attempt
        </button>
        <button className="secondary" onClick={() => open('review', p)}>
          <History />
          Revise
        </button>
        <button className="secondary" onClick={() => open('edit', p)}>
          <Pen />
          Edit
        </button>
      </div>
      <p>{p.statement}</p>
      <p>{p.approach}</p>
      <Code code={p.code} />
      <p>
        {p.time} {p.space} {p.lessons}
      </p>
      <h3>Attempt & revision history</h3>
      <Activity rows={history} />
      {solutions.length > 0 && (
        <details>
          <summary>Compare solutions</summary>
          <div className="two">
            {solutions.map((s) => (
              <div key={s.id}>
                <b>
                  {s.date} · {s.kind}
                </b>
                <Code code={s.code} />
              </div>
            ))}
          </div>
        </details>
      )}
      <button className="subtle" onClick={() => open('versions', p)}>
        Version history
      </button>
    </Modal>
  )
}
export function View({ row: r }: { row: Row }) {
  const { open, close } = useForge()
  const round = r.kind === 'contest' && r.round ? readRound(r.round) : undefined
  const hidden = ['kind', 'id', 'title', 'problem', 'code']
  if (round) hidden.push('round', 'perProblem', 'platform', 'solved', 'missed', 'minutes', 'attempted')
  return (
    <Modal title={r.title} close={close} wide={!!round}>
      {round && <RoundReview row={r} round={round} />}
      {Object.entries(r)
        .filter(([k, v]) => v && !hidden.includes(k))
        .map(([k, v]) => (
          <p key={k}>
            <b>{k.startsWith('question') ? questions[+k.slice(8)] : contestFields[k] || k}</b>
            <br />
            {v}
          </p>
        ))}
      <Code code={r.code} />
      <div className="actions">
        {['contest', 'mistake', 'session', 'note'].includes(r.kind) && (
          <button className="primary" onClick={() => open('edit', r)}>
            Edit
          </button>
        )}
        <button className="secondary" onClick={() => open('versions', r)}>
          Versions
        </button>
        <button className="danger" onClick={() => open('delete', r)}>
          Delete
        </button>
      </div>
    </Modal>
  )
}
export function Revisions() {
  const { data, open } = useForge()
  return (
    <>
      <Heading
        title="Revisions"
        description={data.due.length + ' due · ' + data.recall + '% successful recall'}
      />
      {['Due now', 'Upcoming'].map((name, i) => {
        const list = i
          ? data.problems.filter((r) => r.next > day()).sort((a, b) => a.next.localeCompare(b.next))
          : data.due
        return (
          <Panel key={name} title={name}>
            {list.map((p) => (
              <button key={p.id} className="line" onClick={() => open('review', p)}>
                <div>
                  <b>{p.title}</b>
                  <small>
                    {p.topic} · {p.next}
                  </small>
                </div>
                Start <ChevronRight />
              </button>
            ))}
            {!list.length && <p>{i ? 'Log a solve to schedule recall.' : 'Nothing due today.'}</p>}
          </Panel>
        )
      })}
      <Panel title="Revision history">
        <Activity rows={data.revisions} />
      </Panel>
    </>
  )
}
export function Review({ row: p, base }: { row: Row; base?: Change[] }) {
  const { save, close } = useForge()
  const [start] = useState(Date.now),
    [code, set] = useState(''),
    [show, reveal] = useState(false)
  const seconds = useClock(start)
  async function rate(grade: string) {
    const r = review(p, grade)
    const attempt = create('revision', {
      title: p.title,
      problem: p.id,
      topic: p.topic || '',
      grade,
      code,
      minutes: String(Math.max(1, Math.round(seconds / 60))),
      seconds: String(seconds),
      next: r.next,
    })
    if (await save([{ value: r, base }, { value: attempt }], 'Next revision · ' + r.next)) close()
  }
  return (
    <Modal title={p.title} close={close} wide>
      <div className="actions">
        <Clock3 />
        {clock(seconds)} <External url={p.url} />
        {p.platform}
      </div>
      <p>
        {p.statement ||
          'Read the original question. Reconstruct the algorithm and dry-run one edge case.'}
      </p>
      <Field type="code" label="Your reasoning and C++ solution" value={code} set={set} />
      {!show ? (
        <button className="primary" disabled={!code.trim()} onClick={() => reveal(true)}>
          Compare & rate
        </button>
      ) : (
        <>
          <p>{p.approach}</p>
          <Code code={p.code} />
          <h3>How well did you recall it?</h3>
          <div className="actions">
            {grades.map((g) => (
              <button className="secondary" key={g} onClick={() => rate(g)}>
                {g} · {review(p, g).next}
              </button>
            ))}
          </div>
        </>
      )}
    </Modal>
  )
}
export function Journal() {
  const { rows, open } = useForge()
  const entries = rows.filter((r) => r.kind === 'mistake')
  const counts = reasons
    .map((r, i) => ({ r, i, n: entries.filter((e) => e.category === r).length }))
    .sort((a, b) => b.n - a.n)
  return (
    <>
      <Heading title="WHY I FAILED" description="Turn recurring mistakes into specific practice.">
        <button className="primary" onClick={() => open('edit', create('mistake'))}>
          <Plus />
          Log mistake
        </button>
      </Heading>
      <Panel title="Patterns">
        {counts
          .filter((c) => c.n)
          .map(({ r, n, i }) => (
            <div key={r}>
              <b>
                {r} × {n}
              </b>
              <p>{feedback[i]}</p>
            </div>
          ))}
        {!entries.length && <p>Record what went wrong to see recommendations here.</p>}
      </Panel>
      <Panel title="Journal">
        {entries.map((e) => (
          <button key={e.id} className="line" onClick={() => open('view', e)}>
            <div>
              <b>{e.title}</b>
              <small>
                {e.date} · {e.category}
              </small>
            </div>
            <ChevronRight />
          </button>
        ))}
      </Panel>
    </>
  )
}
export function Contests() {
  const { rows, open } = useForge()
  const contests = rows.filter((r) => r.kind === 'contest').sort((a, b) => a.date.localeCompare(b.date))
  return (
    <>
      <Heading title="Contests" description="Track assessments and review your decisions.">
        <LinkTo page="mocks">Mock rounds</LinkTo>
        <button className="secondary" onClick={() => open('import', undefined, 'contest')}>
          Import CSV
        </button>
        <button className="primary" onClick={() => open('edit', create('contest'))}>
          <Plus />
          Log contest
        </button>
      </Heading>
      <Panel title="Problems solved per contest">
        {contests.some((c) => c.solved) ? (
          <div className="chart">
            <ResponsiveContainer>
              <LineChart
                data={contests.map((c) => ({ ...c, solved: c.solved ? Number(c.solved) : null }))}
              >
                <CartesianGrid stroke="var(--line)" />
                <XAxis dataKey="date" />
                <YAxis allowDecimals={false} />
                <Tooltip contentStyle={{ background: 'var(--surface)' }} />
                <Line dataKey="solved" stroke="var(--accent)" />
              </LineChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <p>Enter solved counts to see your performance trend.</p>
        )}
      </Panel>
      <Panel title="Contest history">
        <Activity rows={contests.reverse()} />
        {!contests.length && (
          <Empty title="No contests logged" text="Add a contest or import college assessment results." />
        )}
      </Panel>
    </>
  )
}
