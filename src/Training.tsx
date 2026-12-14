import { useState } from 'react'
import { ArrowDown, ArrowUp, ChevronRight, Plus, Lightbulb, Clock3 } from 'lucide-react'
import {
  useForge,
  Heading,
  Panel,
  Bar,
  Modal,
  Code,
  Field,
  External,
  clock,
  useClock,
  Activity,
} from './ui'
import { create, day, matches, percent, type Row } from './model'
import { curriculum, practice, drills, drillTopics, extras } from './library'
import type { Change } from './database'
export function Roadmap() {
  const { topics, open, scores, save } = useForge()
  async function move(i: number, delta: number) {
    const order = [...topics]
    const [t] = order.splice(i, 1)
    order.splice(i + delta, 0, t)
    await save(
      order.flatMap((value, index) =>
        value.order === String(index) ? [] : [{ value: { ...value, order: String(index) } }],
      ),
    )
  }
  return (
    <>
      <Heading
        title="Roadmap"
        description="Choose any topic. Check off concepts as you learn, then test your recall."
      >
        <button
          className="primary"
          onClick={() => open('edit', create('topic', { order: String(topics.length) }))}
        >
          <Plus />
          Add topic
        </button>
      </Heading>
      <Panel>
        {topics.map((t, i) => (
          <div className="topicLine" key={t.id}>
            <button className="line" onClick={() => open('topic', t)}>
              <div>
                <b>{t.title}</b>
                <small>
                  {t.skip === 'Yes'
                    ? 'Skipped'
                    : t.complete === 'Yes'
                      ? 'Completed'
                      : scores[t.title].level}{' '}
                  · {t.objective}
                </small>
              </div>
              <Bar value={scores[t.title].score} />
              <span>{scores[t.title].score}%</span>
              <ChevronRight />
            </button>
            <button
              className="icon"
              aria-label={'Move ' + t.title + ' up'}
              disabled={!i}
              onClick={() => move(i, -1)}
            >
              <ArrowUp />
            </button>
            <button
              className="icon"
              aria-label={'Move ' + t.title + ' down'}
              disabled={i === topics.length - 1}
              onClick={() => move(i, 1)}
            >
              <ArrowDown />
            </button>
          </div>
        ))}
      </Panel>
    </>
  )
}
export function Topic({ row: t, base }: { row: Row; base?: Change[] }) {
  const { scores, close, save, open, data } = useForge()
  const [topic, set] = useState(t)
  const score = scores[t.title]
  const checked = topic.checked?.split(',').filter(Boolean) || []
  const weak = topic.weak?.split(',').filter(Boolean) || []
  const toggle = (list: string[], key: string, term: string) =>
    set({
      ...topic,
      [key]: (list.includes(term) ? list.filter((v) => v !== term) : [...list, term]).join(','),
    })
  const store = async (value: Row) => {
    if (await save([{ value, base: base || [] }])) close()
  }
  return (
    <Modal wide title={t.title} close={close}>
      <p>{t.objective}</p>
      <p>Prerequisites · {t.prerequisites}</p>
      {score && (
        <details>
          <summary>
            {score.level} · {score.score}% mastery · See calculation
          </summary>
          <p>
            Weighted average of eight factors. Mastery requires a hard independent solve and three
            successful recalls. Otherwise the score is capped at 79%.
          </p>
          {score.detail.map((d) => (
            <div className="score" key={d.key}>
              <span>
                {d.key} × {d.weight}
              </span>
              <Bar value={d.value} />
              <small>{d.value}%</small>
            </div>
          ))}
        </details>
      )}
      <h3>Concepts & patterns</h3>
      {t.concepts?.split(',').map((term) => (
        <div className="line" key={term}>
          <label className="check">
            <input
              type="checkbox"
              checked={checked.includes(term)}
              onChange={() => toggle(checked, 'checked', term)}
            />
            {term}
          </label>
          <button className="subtle" onClick={() => toggle(weak, 'weak', term)}>
            {weak.includes(term) ? 'Weak · clear' : 'Mark weak'}
          </button>
        </div>
      ))}
      {t.functions && <p>C++17 tools · {t.functions}</p>}
      <Code code={t.code} />
      <p>{t.cost}</p>
      <p>{t.pitfalls}</p>
      <h3>Practice progression</h3>
      {practice(t).map((p) => {
        const found = data.problems.find((b) => matches(b, p))
        return (
          <div key={p.url} className="problemLine">
            <External url={p.url} />
            <button
              className="line"
              onClick={() => open(found ? 'details' : 'edit', found || { ...p, status: 'Not started' })}
            >
              <div>
                <b>{p.title}</b>
                <small>
                  {p.platform} · {p.difficulty}
                </small>
              </div>
              {found ? 'Open' : 'Track'}
              <ChevronRight />
            </button>
          </div>
        )
      })}
      <p>{t.requirements}</p>
      <Field
        label="Personal notes"
        type="textarea"
        value={topic.notes}
        set={(notes) => set({ ...topic, notes })}
      />
      <div className="actions">
        <button className="secondary" onClick={() => open('edit', topic)}>
          Edit topic
        </button>
        <button
          className="secondary"
          onClick={() => store({ ...topic, skip: topic.skip === 'Yes' ? 'No' : 'Yes' })}
        >
          {topic.skip === 'Yes' ? 'Resume' : 'Skip'}
        </button>
        <button
          className="secondary"
          onClick={() => store({ ...topic, complete: topic.complete === 'Yes' ? 'No' : 'Yes' })}
        >
          {topic.complete === 'Yes' ? 'Revisit' : 'Complete topic'}
        </button>
        <button className="primary" onClick={() => store(topic)}>
          Save progress
        </button>
      </div>
    </Modal>
  )
}
export function Lab() {
  const { data, save } = useForge()
  const history = data.drills
  const [index, set] = useState(() => Math.floor(Math.random() * drills.length))
  const [start, tick] = useState(Date.now)
  const [guess, choose] = useState(''),
    [explanation, write] = useState(''),
    [result, show] = useState<Row>()
  const seconds = useClock(result ? 0 : start)
  const [title, question, answer] = drills[index]
  async function submit() {
    const value = create('drill', {
      title,
      topic: curriculum[drillTopics[index]].title,
      question,
      guess,
      explanation,
      answer,
      seconds: String(seconds),
      minutes: String(Math.round(seconds / 60)),
    })
    if (await save([{ value }])) show(value)
  }
  function next() {
    set((index + 1 + Math.floor(Math.random() * (drills.length - 1))) % drills.length)
    tick(Date.now())
    choose('')
    write('')
    show(undefined)
  }
  return (
    <>
      <Heading
        title="Pattern lab"
        description={history.length + ' drills · ' + data.patterns + '% correct'}
      />
      <div className="two">
        <Panel
          title="Identify the pattern"
          icon={Lightbulb}
          aside={
            <span className="actions">
              <Clock3 />
              {clock(result ? +result.seconds : seconds)}
            </span>
          }
        >
          <h2>{question}</h2>
          {result ? (
            <>
              <h3>
                {guess === title ? 'Correct' : 'Review your choice'} · {title}
              </h3>
              <p>{answer}</p>
              <button className="primary" onClick={next}>
                Next challenge
              </button>
            </>
          ) : (
            <>
              <Field
                label="Algorithm"
                options={drills.map((d) => d[0]).sort()}
                value={guess}
                set={choose}
              />
              <Field
                type="textarea"
                label="Why does it work? Explain the invariant or tradeoff."
                value={explanation}
                set={write}
              />
              <button className="primary" disabled={!guess || !explanation.trim()} onClick={submit}>
                Check answer
              </button>
            </>
          )}
        </Panel>
        <Panel title="Accuracy by pattern">
          {drills.map(([name]) => {
            const all = history.filter((r) => r.title === name)
            const right = all.filter((r) => r.guess === r.title)
            return all.length ? (
              <div className="line" key={name}>
                <div>
                  {name}
                  <small>
                    {all.length - right.length} misses ·{' '}
                    {Math.round(all.reduce((s, r) => s + Number(r.seconds), 0) / all.length)}s average
                  </small>
                </div>
                {percent(right.length, all.length)}%
              </div>
            ) : null
          })}
          {!history.length && (
            <p>Complete a drill to see accuracy, missed patterns and identification time.</p>
          )}
        </Panel>
      </div>
      <Panel title="Previous answers">
        <Activity rows={history} />
      </Panel>
    </>
  )
}
export function Vault() {
  const { topics, rows, open } = useForge()
  const [term, search] = useState(''),
    [category, set] = useState('')
  const library = [
    ...rows.filter((r) => r.kind === 'note'),
    ...extras,
    ...topics.map((t) =>
      create('note', {
        title: t.title,
        category: 'Roadmap templates',
        code: t.code || '',
        notes: [t.functions, t.cost, t.pitfalls, t.notes].filter(Boolean).join(' · '),
        date: day(),
      }),
    ),
  ]
  return (
    <>
      <Heading
        title="C++ vault"
        description="C++17 references, implementation templates and your study notes."
      >
        <button className="primary" onClick={() => open('edit', create('note'))}>
          <Plus />
          New note
        </button>
      </Heading>
      <div className="filters">
        <input
          placeholder="Search code, notes, containers…"
          aria-label="Search vault"
          value={term}
          onChange={(e) => search(e.target.value)}
        />
        <select aria-label="Category" value={category} onChange={(e) => set(e.target.value)}>
          <option value="">All categories</option>
          {[...new Set(library.map((r) => r.category).filter(Boolean))].map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </div>
      {library
        .filter(
          (r) =>
            (!category || category === r.category) &&
            Object.values(r).join(' ').toLowerCase().includes(term.toLowerCase()),
        )
        .map((r) => {
          const mine = rows.includes(r)
          return (
            <Panel
              key={r.id}
              title={r.title}
              aside={
                <button
                  className="secondary"
                  onClick={() => open('edit', mine ? r : { ...r, id: crypto.randomUUID(), date: day() })}
                >
                  {mine ? 'Edit' : 'Customize'}
                </button>
              }
            >
              <small>{r.category}</small>
              <Code code={r.code} />
              <p>{r.notes}</p>
            </Panel>
          )
        })}
    </>
  )
}
