import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import {
  AlarmClock,
  ArrowRight,
  ChevronRight,
  CircleCheck,
  ClipboardList,
  CodeXml,
  History,
  Lightbulb,
  RotateCcw,
  ScanEye,
  Target,
  Timer,
  Trophy,
} from 'lucide-react'
import { bounds, challenges, formatInput, type Challenge } from './challenges'
import {
  begin,
  challengeFor,
  contest,
  draftKey,
  draw,
  practiceQueue,
  readRound,
  results,
  saveDraft,
  switchTo,
  type Round,
  type Work,
} from './rounds'
import { Bar, clock, Heading, Panel, useClock, useForge } from './ui'
import './rounds.css'

export function RoundReminder() {
  const { db } = useForge()
  const round = useLiveQuery(async () => {
    const item = await db.meta.get(draftKey)
    return item && readRound(item.value)
  }, [db])
  const elapsed = useClock(round?.started ?? 0)
  if (!round) return null
  return (
    <a className="roundReminder actions" href="#mocks">
      <Timer /> {elapsed >= round.limit ? 'Time is up' : clock(round.limit - elapsed) + ' left'}
      <b>Return to round</b>
      <ChevronRight />
    </a>
  )
}

function Setup({ start }: { start: (r: Round) => void }) {
  const { rows, open, timer } = useForge()
  const history = results(rows)
  const queue = practiceQueue(history)
  const [mixed, mode] = useState(false)
  const [key, choose] = useState('')
  const [duration, setDuration] = useState('25')
  const valid = Number.isInteger(+duration) && +duration >= 1 && +duration <= 180
  function changeMode(m: boolean) {
    mode(m)
    setDuration(m ? '60' : '25')
  }
  function launch(task?: Challenge) {
    if (!valid) return
    start(begin(task ? [task] : draw(history, mixed), +duration))
  }
  return (
    <>
      <Heading
        title="Mock rounds"
        description="Practise choosing a problem, explaining your approach and testing it under time pressure."
      />
      <div className="roundSetup">
        <Panel title="Build a round" icon={Timer} className="builder">
          <div className="roundList modes">
            <button aria-pressed={!mixed} onClick={() => changeMode(false)}>
              <span className="tile lime">
                <CodeXml />
              </span>
              <strong>Mock interview</strong>
              <small>One problem · 25 min default</small>
            </button>
            <button aria-pressed={mixed} onClick={() => changeMode(true)}>
              <span className="tile purple">
                <Trophy />
              </span>
              <strong>Mock contest</strong>
              <small>Three problems · 60 min default</small>
            </button>
          </div>
          <div className="setupFields">
            {mixed ? (
              <p>
                Scan three questions with hidden difficulty. Choose your order and keep an eye on the
                time spent on each one.
              </p>
            ) : (
              <label>
                Problem
                <select value={key} onChange={(e) => choose(e.target.value)}>
                  <option value="">Surprise me · least practised first</option>
                  {challenges.map((c) => (
                    <option key={c.key} value={c.key}>
                      {c.title} · {c.difficulty}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label>
              Minutes
              <input
                type="number"
                min="1"
                max="180"
                value={duration}
                onChange={(e) => setDuration(e.target.value)}
              />
            </label>
          </div>
          {!valid && <p role="alert">Choose a whole number of minutes from 1 to 180.</p>}
          <button
            className="primary"
            disabled={!valid}
            onClick={() => launch(mixed ? undefined : challenges.find((c) => c.key === key))}
          >
            Start round <ArrowRight />
          </button>
          <p>
            The clock keeps running across reloads. Drafts stay on this device. Finished rounds go to
            Contests.
          </p>
          {timer > 0 && (
            <p className="orange">
              Your focus timer is running. Stop it first to avoid logging the same time twice.
            </p>
          )}
        </Panel>
        <Panel title="How to practise" icon={Target} className="playbook">
          <div>
            <span className="tile blue">
              <ScanEye />
            </span>
            <div>
              <b>Read before coding</b>
              <p>Restate the task, identify the key constraint and pick a starting point.</p>
            </div>
          </div>
          <div>
            <span className="tile purple">
              <ClipboardList />
            </span>
            <div>
              <b>Predict three outputs</b>
              <p>
                Trace the cases by hand. You grade your own C++ solution. The app checks your
                predictions.
              </p>
            </div>
          </div>
          <div>
            <span className="tile lime">
              <RotateCcw />
            </span>
            <div>
              <b>Replay and retry</b>
              <p>Step through the reference solution, try new inputs and revisit missed cases.</p>
            </div>
          </div>
        </Panel>
      </div>
      {queue.length > 0 && (
        <Panel title="Retry queue" icon={RotateCcw}>
          <p>
            Retry any unfinished, hinted or missed problem in a {valid ? duration + '-minute' : 'timed'}{' '}
            interview. Solve it unaided with all three outputs correct to clear it.
          </p>
          {queue.map((c) => (
            <button className="line" key={c.key} disabled={!valid} onClick={() => launch(c)}>
              <div>
                <b>{c.title}</b>
                <small>
                  {c.topic} · {c.difficulty}
                </small>
              </div>
              <span>
                Retry <ArrowRight />
              </span>
            </button>
          ))}
        </Panel>
      )}
      {history.length > 0 && (
        <Panel title="Round history" icon={History}>
          {history.map(({ row, round }) => (
            <button key={row.id} className="line" onClick={() => open('view', row)}>
              <div>
                <b>{row.title}</b>
                <small>
                  {row.date} · {row.solved} of {round.work.length} solved
                </small>
              </div>
              <span>
                Review <ChevronRight />
              </span>
            </button>
          ))}
        </Panel>
      )}
    </>
  )
}

function Notebook({
  work,
  update,
  expired,
}: {
  work: Work
  update: (patch: Partial<Work>) => void
  expired: boolean
}) {
  const task = challengeFor(work)
  return (
    <div className="two notebook">
      <Panel title={task.title} icon={Target}>
        <p className="statement">{task.prompt}</p>
        <code className="limits">{bounds(task)}</code>
        <fieldset disabled={expired}>
          <label>
            Restate the problem and plan your approach
            <textarea
              rows={3}
              maxLength={3000}
              placeholder="What must I return? What stays true on each step?"
              value={work.plan}
              onChange={(e) => update({ plan: e.target.value })}
            />
          </label>
          {work.hint ? (
            <p className="roundAdvice">Hint used · {task.hint}</p>
          ) : (
            <button className="textLink" onClick={() => update({ hint: true })}>
              <Lightbulb />
              Reveal hint · marks as assisted
            </button>
          )}
          <h3>Predict the output</h3>
          <small>Enter one integer for each case. Answers appear after the round.</small>
          {task.examples.map((e, i) => (
            <label key={i} className="guess">
              <code>{formatInput(e)}</code>
              <input
                aria-label={'Prediction ' + (i + 1)}
                placeholder="Output"
                value={work.predictions[i]}
                maxLength={16}
                onChange={(e) => {
                  const v = e.target.value
                  if (/^[+-]?\d*$/.test(v))
                    update({ predictions: work.predictions.map((s, j) => (i === j ? v : s)) })
                }}
              />
            </label>
          ))}
        </fieldset>
      </Panel>
      <Panel title="Solution draft" icon={CodeXml} aside={<small>C++17</small>}>
        <fieldset disabled={expired}>
          <textarea
            className="code"
            rows={14}
            maxLength={20000}
            aria-label="C++ draft"
            value={work.code}
            placeholder="// Write your solution here"
            spellCheck={false}
            onChange={(e) => update({ code: e.target.value })}
          />
          <label>
            Time and space complexity
            <input
              value={work.cost}
              maxLength={200}
              placeholder="Explain the cost of your approach"
              onChange={(e) => update({ cost: e.target.value })}
            />
          </label>
        </fieldset>
        <label className="check">
          <input
            type="checkbox"
            checked={work.solved}
            onChange={(e) => update({ solved: e.target.checked })}
          />
          I solved this problem{work.hint ? ' with a hint' : ''}
        </label>
        {!work.hint && (
          <label className="check">
            <input
              type="checkbox"
              checked={!!work.outsideHelp}
              onChange={(e) => update({ outsideHelp: e.target.checked })}
            />
            I used outside help
          </label>
        )}
        <p>Self-assessment only. This editor saves your code without running it.</p>
      </Panel>
    </div>
  )
}

function Active({
  round,
  update,
  end,
  status,
}: {
  round: Round
  update: (next: Round) => void
  end: (save: boolean) => void
  status: string
}) {
  const elapsed = useClock(round.started)
  const remaining = Math.max(0, round.limit - elapsed)
  const active = round.active
  const work = round.work[active]
  const timed = switchTo(round, active, round.started + elapsed * 1000)
  const mixed = round.work.length > 1
  const checkpoint =
    mixed && work && !work.solved && timed.work[active].seconds >= Math.min(900, round.limit / 3)
  function patch(fields: Partial<Work>) {
    if (
      Date.now() >= round.started + round.limit * 1000 &&
      fields.solved === undefined &&
      fields.outsideHelp === undefined
    )
      return
    update({ ...round, work: round.work.map((w, i) => (i === active ? { ...w, ...fields } : w)) })
  }
  function focus(i: number) {
    update(switchTo(round, i))
  }
  return (
    <>
      <div className="roundClock panel">
        <div className="actions">
          <h2 className={remaining < 60 ? 'orange' : 'lime'} role="timer">
            <AlarmClock />
            {clock(remaining)}
          </h2>
          <div>
            <b>{mixed ? 'Mock contest' : 'Mock interview'}</b>
            <small>{status}</small>
          </div>
          <button className="subtle" onClick={() => end(false)}>
            Discard
          </button>
          <button className="primary" onClick={() => end(true)}>
            Finish round
          </button>
        </div>
        <Bar value={(100 * remaining) / round.limit} />
      </div>
      {!remaining ? (
        <p className="roundAdvice" role="status">
          Time is up. Check your self-assessment for each question, then finish to see your results.
        </p>
      ) : checkpoint ? (
        <p className="roundAdvice" role="status">
          Checkpoint reached. If you’re stuck, switch questions and return later.
        </p>
      ) : null}
      {mixed && (
        <>
          {active < 0 ? (
            <Heading
              title="Scan the questions"
              description="Choose the quickest win first. You can change questions at any time."
            />
          ) : (
            <button className="textLink overviewLink" onClick={() => focus(-1)}>
              <ScanEye />
              Compare all questions
            </button>
          )}
          <div className={'roundList' + (active < 0 ? ' scan' : '')}>
            {timed.work.map((w, i) => (
              <button key={w.key} aria-pressed={active === i} onClick={() => focus(i)}>
                <b>
                  {String.fromCharCode(65 + i)} · {challengeFor(w).title}{' '}
                  {w.solved && <CircleCheck className="lime" />}
                </b>
                {active < 0 && <p>{challengeFor(w).prompt}</p>}
                <small>
                  {clock(w.seconds)} ·{' '}
                  {w.solved
                    ? 'Solved'
                    : active < 0
                      ? 'Open question →'
                      : w.hint
                        ? 'Hint used'
                        : 'Unsolved'}
                </small>
              </button>
            ))}
          </div>
        </>
      )}
      {work && <Notebook key={work.key} work={work} update={patch} expired={!remaining} />}
    </>
  )
}

export function MockRounds() {
  const { db, open, notify } = useForge()
  const [round, set] = useState<Round | null>()
  const [error, fail] = useState('')
  const [busy, wait] = useState(false)
  const [pending, count] = useState(0)
  useEffect(() => {
    let alive = true
    db.meta
      .get(draftKey)
      .then((item) => {
        if (!alive) return
        const draft = item ? readRound(item.value) : null
        if (draft === undefined) fail('Cannot open the saved draft. Its data is still on this device.')
        else set(draft)
      })
      .catch((e) => fail(String(e)))
    return () => {
      alive = false
    }
  }, [db])

  function update(next: Round) {
    if (error || busy) return
    set(next)
    count((n) => n + 1)
    void saveDraft(db, round ?? null, next)
      .catch((e) => fail(String(e)))
      .finally(() => count((n) => n - 1))
  }
  async function end(save: boolean) {
    if (!round || busy || error) return
    const stopped = Date.now()
    if (
      !confirm(
        save
          ? 'Finish and save this round to Contests? Your predictions will be graded.'
          : 'Discard this draft and its code? This cannot be undone.',
      )
    )
      return
    wait(true)
    try {
      const row = save ? contest(switchTo(round, round.active, stopped)) : undefined
      await saveDraft(db, round, null, row)
      set(null)
      if (row) open('view', row)
      else notify('Round discarded')
    } catch (e) {
      fail(String(e))
    } finally {
      wait(false)
    }
  }
  if (!round && !error)
    return round === undefined ? <p>Checking for a saved draft…</p> : <Setup start={update} />
  return (
    <>
      {error && (
        <Panel>
          <p role="alert">Draft could not be saved or opened. {error}</p>
          <button className="secondary" onClick={() => location.reload()}>
            Reload workspace
          </button>
        </Panel>
      )}
      {round && (
        <fieldset disabled={busy || !!error} className="activeRound">
          <Active
            round={round}
            update={update}
            end={end}
            status={error ? 'Unsaved changes' : pending ? 'Saving…' : 'Draft saved on this device'}
          />
        </fieldset>
      )}
    </>
  )
}
