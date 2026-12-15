import { challenges, trace, type Challenge } from './challenges'
import type { ForgeDB } from './database'
import { create, day, type Row } from './model'

export type Work = {
  key: string
  seconds: number
  plan: string
  code: string
  cost: string
  predictions: string[]
  hint: boolean
  outsideHelp?: boolean
  solved: boolean
}
export type Round = {
  id: string
  started: number
  limit: number
  scan: number
  active: number
  work: Work[]
}
export const draftKey = 'mock-round-v1'
export const challengeFor = (w: Work) => challenges.find((c) => c.key === w.key)!
export function readRound(raw: string): Round | undefined {
  try {
    const r: Round = JSON.parse(raw)
    if (
      typeof r.id !== 'string' ||
      !Number.isSafeInteger(r.started) ||
      !Number.isSafeInteger(r.limit) ||
      r.limit <= 0 ||
      !Number.isSafeInteger(r.scan) ||
      !Array.isArray(r.work) ||
      ![1, 3].includes(r.work.length) ||
      !Number.isInteger(r.active) ||
      r.active < -1 ||
      r.active >= r.work.length
    )
      return
    if (
      r.work.every(
        (w) =>
          challengeFor(w) &&
          Number.isSafeInteger(w.seconds) &&
          w.seconds >= 0 &&
          typeof w.hint === 'boolean' &&
          (w.outsideHelp === undefined || typeof w.outsideHelp === 'boolean') &&
          typeof w.solved === 'boolean' &&
          [w.plan, w.code, w.cost].every((s) => typeof s === 'string') &&
          Array.isArray(w.predictions) &&
          w.predictions.length === challengeFor(w).examples.length &&
          w.predictions.every((s) => typeof s === 'string'),
      )
    )
      return r
  } catch {
    return
  }
}

export function results(rows: Row[]) {
  return rows
    .filter((r) => r.kind === 'contest' && r.round)
    .flatMap((row) => {
      const round = readRound(row.round)
      return round ? [{ row, round }] : []
    })
    .sort((a, b) => b.round.started - a.round.started)
}
export function correctPrediction(s: string, answer: number) {
  return /^[+-]?\d+$/.test(s.trim()) && Number(s) === answer
}
export function hits(w: Work) {
  const task = challengeFor(w)
  return task.examples.filter((e, i) => correctPrediction(w.predictions[i], trace(task, e).answer))
    .length
}
export function assisted(w: Work) {
  return w.hint || !!w.outsideHelp
}
export function needsPractice(w: Work) {
  return !w.solved || assisted(w) || hits(w) < w.predictions.length
}
export function practiceQueue(history: ReturnType<typeof results>) {
  const latest = new Map<string, Work>()
  for (const { round } of history)
    for (const w of round.work) if (!latest.has(w.key)) latest.set(w.key, w)
  return [...latest.values()].filter(needsPractice).map(challengeFor)
}

// Prefer less practised questions, breaking ties randomly. Each contest includes a quick win.
export function draw(history: ReturnType<typeof results>, mixed: boolean) {
  const counts = new Map<string, number>()
  for (const { round } of history)
    for (const w of round.work) counts.set(w.key, (counts.get(w.key) || 0) + 1)
  const pool = challenges
    .map((c) => ({ c, rank: (counts.get(c.key) || 0) + Math.random() }))
    .sort((a, b) => a.rank - b.rank)
    .map((p) => p.c)
  if (!mixed) return pool.slice(0, 1)
  const easy = pool.find((c) => c.difficulty === 'Easy')!
  const harder = pool.filter((c) => c.difficulty !== 'Easy').slice(0, 2)
  harder.splice(Math.floor(Math.random() * 3), 0, easy)
  return harder
}
export function begin(tasks: Challenge[], minutes: number, now = Date.now()): Round {
  return {
    id: crypto.randomUUID(),
    started: now,
    limit: minutes * 60,
    scan: 0,
    active: tasks.length === 1 ? 0 : -1,
    work: tasks.map((c) => ({
      key: c.key,
      seconds: 0,
      plan: '',
      code: '',
      cost: '',
      predictions: c.examples.map(() => ''),
      hint: false,
      solved: false,
    })),
  }
}
export const spent = (r: Round) => r.scan + r.work.reduce((t, w) => t + w.seconds, 0)
// Every second belongs to exactly one question or to the initial scan, even after a reload.
export function switchTo(r: Round, index: number, now = Date.now()): Round {
  const extra = Math.max(0, Math.min(r.limit, Math.floor((now - r.started) / 1000)) - spent(r))
  return {
    ...r,
    active: index,
    scan: r.scan + (r.active === -1 ? extra : 0),
    work: r.work.map((w, i) => (i === r.active ? { ...w, seconds: w.seconds + extra } : w)),
  }
}
export const attempted = (w: Work) =>
  Boolean(
    w.solved ||
    assisted(w) ||
    w.plan.trim() ||
    w.code.trim() ||
    w.cost.trim() ||
    w.predictions.some((v) => v.trim()),
  )
export function report(r: Round) {
  const done = r.work.filter((w) => w.solved)
  const missed = r.work.filter((w) => !w.solved && challengeFor(w).difficulty === 'Easy')
  const predictions = r.work.reduce((s, w) => s + hits(w), 0)
  const total = r.work.reduce((s, w) => s + w.predictions.length, 0)
  const longest = r.work.reduce((a, b) => (a.seconds >= b.seconds ? a : b))
  const suggestion =
    missed.length && r.work.length > 1
      ? 'Try ' + challengeFor(missed[0]).title + ' first next time. Write one edge case before you code.'
      : r.work.length > 1 && longest.seconds > r.limit / 2 && !longest.solved
        ? 'You spent over half the round on ' +
          challengeFor(longest).title +
          '. Switch earlier and return with fresh eyes.'
        : predictions < total
          ? 'Replay the missed cases. Stop at the first step where your reasoning differs.'
          : done.length < r.work.length
            ? 'Your predictions were accurate. Write the loop invariant before attempting the remaining code.'
            : done.some(assisted)
              ? 'Try the assisted questions again without help. Explain why each step is safe.'
              : done.some((w) => !w.cost.trim())
                ? 'Explain the time and space cost of each solution before your next round.'
                : 'Try a shorter round or explain your approach aloud while you work.'
  return { done, missed, predictions, total, suggestion }
}

export function contest(r: Round) {
  const { done, missed } = report(r)
  return create('contest', {
    id: r.id,
    date: day(new Date(r.started)),
    platform: 'DSA Forge',
    title:
      r.work.length === 1
        ? 'Mock interview · ' + challengeFor(r.work[0]).title
        : 'Mock contest · ' + r.limit / 60 + ' min',
    attempted: String(r.work.filter(attempted).length),
    solved: String(done.length),
    missed: String(missed.length),
    minutes: String(Math.round(spent(r) / 60)),
    round: JSON.stringify(r),
    perProblem: r.work.map((w) => challengeFor(w).title + ' · ' + w.seconds + 's').join('\n'),
  })
}

// Compare drafts in the same transaction as the write. A stale tab cannot overwrite or
// resurrect work, and the completed contest and removal of its draft are atomic.
export async function saveDraft(
  db: ForgeDB,
  previous: Round | null,
  next: Round | null,
  finished?: Row,
) {
  await db.transaction('rw', db.meta, db.changes, async () => {
    const raw = (await db.meta.get(draftKey))?.value
    if (raw !== (previous ? JSON.stringify(previous) : undefined))
      throw Error('This draft changed in another tab. Copy any unsaved text before reloading.')
    if (finished) {
      if (finished.id !== previous?.id || (await db.changes.where('record').equals(finished.id).count()))
        throw Error('Round already saved. Reload to see the result.')
      await db.commit([{ value: finished }])
    }
    if (next) await db.meta.put({ key: draftKey, value: JSON.stringify(next) })
    else await db.meta.delete(draftKey)
  })
}
