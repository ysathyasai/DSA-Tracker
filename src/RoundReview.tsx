import { useState } from 'react'
import { ChevronLeft, ChevronRight, RotateCcw, CalendarPlus, BookOpen, NotebookPen } from 'lucide-react'
import { bounds, customExample, formatInput, trace, type Challenge } from './challenges'
import {
  assisted,
  attempted,
  challengeFor,
  correctPrediction,
  hits,
  report,
  spent,
  type Round,
  type Work,
} from './rounds'
import { create, day, matches, shift, type Row } from './model'
import { Bar, clock, Code, Field, useForge } from './ui'

function Walkthrough({ task, work }: { task: Challenge; work: Work }) {
  const [selected, choose] = useState(() =>
    Math.max(
      0,
      task.examples.findIndex((e, i) => !correctPrediction(work.predictions[i], trace(task, e).answer)),
    ),
  )
  const sample = task.examples[selected]
  const [raw, edit] = useState(sample.values.join(', '))
  const [param, setParam] = useState(String(sample.k ?? ''))
  const [index, seek] = useState(0)
  const example = customExample(task, raw, param)
  const playback = typeof example === 'string' ? null : trace(task, example)
  const frame = playback?.frames[index]
  function load(i: number) {
    choose(i)
    const e = task.examples[i]
    edit(e.values.join(', '))
    setParam(String(e.k ?? ''))
    seek(0)
  }
  return (
    <div className="walkthrough">
      <h3>Dry-run replay</h3>
      <p>
        Choose a case to see where your prediction diverged. Edit the values to test your own edge cases.
      </p>
      {task.examples.map((e, i) => {
        const guess = work.predictions[i].trim()
        const correct = trace(task, e).answer
        const match = correctPrediction(guess, correct)
        return (
          <button
            key={i}
            className="caseLine"
            aria-pressed={selected === i && raw === e.values.join(', ') && param === String(e.k ?? '')}
            onClick={() => load(i)}
          >
            <code>{formatInput(e)}</code>
            <span className={match ? 'lime' : 'orange'}>
              {guess ? 'You predicted ' + guess : 'Skipped'} · Answer {correct}
            </span>
          </button>
        )
      })}
      <div className="replayControls">
        <Field
          label="Values"
          value={raw}
          set={(s) => {
            edit(s)
            seek(0)
          }}
        />
        {sample.k !== undefined && (
          <Field
            label="k"
            value={param}
            set={(s) => {
              setParam(s)
              seek(0)
            }}
          />
        )}
      </div>
      {typeof example === 'string' ? (
        <p role="alert">{example}</p>
      ) : (
        playback &&
        frame && (
          <>
            <div className="traceCells" aria-label="Array with zero-based indices">
              {example.values.map((v, i) => (
                <div key={i} className={frame.indices.includes(i) ? 'marked' : ''}>
                  <small>{i}</small>
                  <b>{v}</b>
                </div>
              ))}
            </div>
            <div className="frameText" aria-live="polite">
              {frame.state}
            </div>
            <Bar value={((index + 1) * 100) / playback.frames.length} />
            <div className="actions playback">
              <button className="icon" aria-label="Restart trace" onClick={() => seek(0)}>
                <RotateCcw />
              </button>
              <button
                className="icon"
                aria-label="Previous step"
                disabled={!index}
                onClick={() => seek(index - 1)}
              >
                <ChevronLeft />
              </button>
              <b>
                Step {index + 1} of {playback.frames.length}
              </b>
              <button
                className="icon"
                aria-label="Next step"
                disabled={index === playback.frames.length - 1}
                onClick={() => seek(index + 1)}
              >
                <ChevronRight />
              </button>
              <strong className="lime">Output {playback.answer}</strong>
            </div>
          </>
        )
      )}
    </div>
  )
}

function Track({ task, work, row }: { task: Challenge; work: Work; row: Row }) {
  const { data, open } = useForge()
  const problem = create('problem', {
    title: task.title,
    external: 'forge-' + task.key,
    platform: 'DSA Forge',
    difficulty: task.difficulty,
    topic: task.topic,
    date: row.date,
    statement: task.prompt + '\n' + bounds(task),
    next: shift(day(), 1),
    status: work.solved
      ? assisted(work)
        ? 'Solved with help'
        : 'Solved independently'
      : attempted(work)
        ? 'Attempted'
        : 'Not started',
    hints: work.hint ? '1' : '0',
    code: work.code,
    approach: work.plan,
    lessons: work.cost,
  })
  const existing = data.problems.find((p) => matches(p, problem))
  function logMistake() {
    const errors = task.examples.flatMap((e, i) => {
      const guess = work.predictions[i].trim()
      const answer = trace(task, e).answer
      return guess && !correctPrediction(guess, answer)
        ? [formatInput(e) + ' → predicted ' + guess + ', expected ' + answer]
        : []
    })
    open(
      'edit',
      create('mistake', {
        title: task.title,
        topic: task.topic,
        date: row.date,
        problem: existing?.id || '',
        category: !work.solved && task.difficulty === 'Easy' ? 'Missed easy question' : '',
        wrong: errors.join('\n'),
        correct: task.hint,
      }),
    )
  }
  return (
    <>
      {existing ? (
        <button className="secondary" onClick={() => open('details', existing)}>
          <BookOpen />
          Open tracked problem
        </button>
      ) : (
        <button className="secondary" onClick={() => open('edit', problem)}>
          <CalendarPlus />
          Schedule revision
        </button>
      )}
      <button className="secondary" onClick={logMistake}>
        <NotebookPen />
        Log mistake
      </button>
    </>
  )
}

export function RoundReview({ round, row }: { round: Round; row: Row }) {
  const { predictions, total, done, missed, suggestion } = report(round)
  const [index, select] = useState(0)
  const work = round.work[index]
  const task = challengeFor(work)
  return (
    <div className="roundReview">
      <div className="roundStats">
        <div>
          <b>
            {done.length}/{round.work.length}
          </b>
          <small>Self-reported solves</small>
        </div>
        <div>
          <b>
            {predictions}/{total}
          </b>
          <small>Correct predictions</small>
        </div>
        <div>
          <b>{missed.length}</b>
          <small>Easy missed</small>
        </div>
        <div>
          <b>{clock(spent(round))}</b>
          <small>Time used</small>
        </div>
      </div>
      <p className="roundAdvice">{suggestion}</p>
      {round.work.length > 1 && (
        <div className="roundList">
          {round.work.map((w, i) => (
            <button key={w.key} aria-pressed={index === i} onClick={() => select(i)}>
              <b>{challengeFor(w).title}</b>
              <small>
                {clock(w.seconds)} · {w.solved ? 'Solved' : 'Unsolved'}
                {assisted(w) ? ' · Assisted' : ''}
              </small>
            </button>
          ))}
        </div>
      )}
      {round.work.length > 1 && <p>Time scanning questions · {clock(round.scan)}</p>}
      <div className="reviewTask" key={work.key}>
        <div className="actions">
          <h2>{task.title}</h2>
          <b className={task.difficulty}>{task.difficulty}</b>
          <span className="purple">{task.topic}</span>
          {assisted(work) && <small>{work.hint ? 'Hint used' : 'Outside help'}</small>}
        </div>
        <p>{task.prompt}</p>
        <p>{task.hint}</p>
        <div className="actions">
          <Track task={task} work={work} row={row} />
          <small>
            {hits(work)} of {work.predictions.length} predictions correct
          </small>
        </div>
        {(work.plan || work.cost || work.code) && (
          <details>
            <summary>Your notes and draft</summary>
            <p>{work.plan}</p>
            <p>{work.cost}</p>
            <Code code={work.code} />
          </details>
        )}
        <details>
          <summary>Reference solution · C++17</summary>
          <p>{task.complexity}</p>
          <small>Use the standard library headers and std namespace.</small>
          <Code code={task.code} />
        </details>
        <Walkthrough task={task} work={work} />
      </div>
    </div>
  )
}
