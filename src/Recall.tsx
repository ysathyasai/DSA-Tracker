import { useEffect, useState } from 'react'
import { Clock3, CircleCheck, Pause, SkipForward } from 'lucide-react'
import type { Change } from './database'
import { grades, review, type Row } from './model'
import { Bar, Code, External, Field, Modal, clock, useClock, useForge } from './ui'
import { revisionEdits, storeSprint, type Sprint } from './revisionPlan'

type Answer = { code: string; revealed: boolean }
function Recall({
  problem: p,
  answer,
  change,
  seconds,
  rate,
  disabled,
}: {
  problem: Row
  answer: Answer
  change: (a: Answer) => void
  seconds: number
  rate: (grade: string) => void
  disabled: boolean
}) {
  const { rows } = useForge()
  const mistake = rows.find((r) => r.kind === 'mistake' && r.problem === p.id && (r.wrong || r.avoid))
  return (
    <>
      <div className="actions">
        <Clock3 />
        {clock(seconds)} <External url={p.url} />
        {p.platform}
      </div>
      <p>
        {p.statement ||
          'Read the original question. Reconstruct the algorithm and dry-run one edge case.'}
      </p>
      <fieldset disabled={disabled}>
        <Field
          type="code"
          label="Your reasoning and C++ solution"
          value={answer.code}
          set={(code) => change({ ...answer, code })}
        />
        {!answer.revealed ? (
          <button
            className="primary"
            disabled={!answer.code.trim()}
            onClick={() => change({ ...answer, revealed: true })}
          >
            Compare & rate
          </button>
        ) : (
          <>
            <h3>Compare with your saved approach</h3>
            <p>
              {p.approach ||
                (!p.code
                  ? 'No saved solution yet. Check your invariant, complexity and boundary cases.'
                  : '')}
            </p>
            <Code code={p.code} />
            {(p.time || p.space) && <p>{[p.time, p.space].filter(Boolean).join(' · ')}</p>}
            {mistake && (
              <div className="pastMistake">
                <b>Last mistake · {mistake.category}</b>
                {mistake.wrong && <p>{mistake.wrong}</p>}
                {mistake.avoid && <p>Next time · {mistake.avoid}</p>}
              </div>
            )}
            <h3>How well did you recall it?</h3>
            <p>Choose a rating to schedule the next review.</p>
            <div className="actions">
              {grades.map((g) => (
                <button
                  className="secondary"
                  key={g}
                  disabled={!answer.code.trim()}
                  onClick={() => rate(g)}
                >
                  {g} · {review(p, g).next}
                </button>
              ))}
            </div>
          </>
        )}
      </fieldset>
    </>
  )
}

export function Review({ row: p, base }: { row: Row; base?: Change[] }) {
  const { close, save, map } = useForge()
  const [start] = useState(Date.now)
  const seconds = useClock(start)
  const [answer, change] = useState({ code: '', revealed: false })
  const [busy, wait] = useState(false)
  const current = map.get(p.id)
  const changed = !base || current?.length !== 1 || current[0].op !== base[0].op
  async function rate(grade: string) {
    if (!base || busy || changed) return
    wait(true)
    const edits = revisionEdits(p, base, answer.code, grade, seconds)
    if (await save(edits, 'Next revision · ' + edits[0].value.next)) close()
    else wait(false)
  }
  return (
    <Modal title={p.title} close={close} wide>
      {changed && (
        <p role="alert">
          This problem changed. Copy your work and reopen the problem to review the latest version.
        </p>
      )}
      <Recall
        problem={p}
        answer={answer}
        change={change}
        seconds={seconds}
        rate={rate}
        disabled={busy || changed}
      />
    </Modal>
  )
}

export function ReviewSprint({ initial }: { initial: string }) {
  const { db, map, close } = useForge()
  const [s, show] = useState<Sprint>(() => JSON.parse(initial))
  const [timer, restart] = useState(() => ({ start: Date.now(), offset: s.seconds }))
  const [busy, wait] = useState(false)
  const [error, fail] = useState('')
  const [pending, count] = useState(0)
  const card = s.items[s.done.length]
  const seconds = useClock(card ? timer.start : 0) + timer.offset
  const spent = s.done.reduce((n, r) => n + r.seconds, 0)
  const current = card && map.get(card.id)
  const valid = current?.length === 1 && current[0].op === card.op && !current[0].deleted
  function edit(answer: Answer) {
    const next = { ...s, ...answer, seconds }
    show(next)
    count((n) => n + 1)
    void storeSprint(db, s, next)
      .catch((e) => fail(String(e)))
      .finally(() => count((n) => n - 1))
  }
  useEffect(() => {
    if (card && valid && !busy && !error && !pending && seconds - s.seconds >= 15)
      edit({ code: s.code, revealed: s.revealed })
  })
  async function pause() {
    if (busy) return
    if (!card || error) return close()
    wait(true)
    try {
      await storeSprint(db, s, { ...s, seconds })
      close()
    } catch (e) {
      fail(String(e))
      wait(false)
    }
  }
  async function advance(grade: string) {
    if (busy || error || (!valid && grade)) return
    if (
      !grade &&
      s.code.trim() &&
      !confirm('Skip this problem and discard its draft? It will stay on its existing schedule.')
    )
      return
    wait(true)
    const edits =
      grade && current ? revisionEdits(current[0].value, current, s.code, grade, seconds) : []
    const result = { grade, seconds, next: edits[0]?.value.next || '' }
    const next = { ...s, done: [...s.done, result], code: '', revealed: false, seconds: 0 }
    try {
      await storeSprint(db, s, next.done.length === s.items.length ? null : next, edits)
      restart({ start: Date.now(), offset: 0 })
      show(next)
    } catch (e) {
      fail(String(e))
    } finally {
      wait(false)
    }
  }
  if (!card) {
    const graded = s.done.filter((d) => d.grade)
    const again = graded.filter((d) => d.grade === 'Again').length
    return (
      <Modal title="Session complete" close={close}>
        <h2>
          <CircleCheck className="lime" /> {graded.length} reviewed · {s.done.length - graded.length}{' '}
          skipped
        </h2>
        <p>
          {clock(spent)} elapsed · {again} rated Again. Skipped problems keep their original dates.
        </p>
        {s.done.map((d, i) => (
          <div className="line" key={s.items[i].id}>
            <div>
              <b>{s.items[i].title}</b>
              <small>{d.next ? 'Next review · ' + d.next : 'Skipped'}</small>
            </div>
            <b>{d.grade}</b>
          </div>
        ))}
        <div className="actions end">
          <button className="primary" onClick={close}>
            Done
          </button>
        </div>
      </Modal>
    )
  }
  return (
    <Modal key={card.id} title={card.title} close={pause} wide>
      <div className="sessionProgress">
        <div className="planMeta">
          <b>
            Review {s.done.length + 1} of {s.items.length}
          </b>
          <small>
            {clock(spent + seconds)} / {s.budget} min
          </small>
        </div>
        <Bar value={(100 * s.done.length) / s.items.length} />
        <small>
          {spent + seconds >= s.budget * 60
            ? 'Time target reached. Finish this card or pause.'
            : pending
              ? 'Saving draft…'
              : 'Close to pause on this device'}
        </small>
      </div>
      {error && <p role="alert">{error}</p>}
      {valid ? (
        <Recall
          problem={current[0].value}
          answer={s}
          seconds={seconds}
          change={edit}
          rate={advance}
          disabled={busy || !!error}
        />
      ) : (
        <>
          <p role="alert">
            This problem changed or was removed. Copy any work you want to keep, then skip it to
            continue.
          </p>
          {s.code && <Code code={s.code} />}
        </>
      )}
      <div className="actions end">
        <button className="subtle" disabled={busy} onClick={pause}>
          <Pause />
          {error ? 'Close' : 'Pause'}
        </button>
        <button className="secondary" disabled={busy || !!error} onClick={() => advance('')}>
          <SkipForward />
          Skip
        </button>
      </div>
    </Modal>
  )
}
