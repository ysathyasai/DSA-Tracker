import { v5 as uuid } from 'uuid'
import { heads, type ForgeDB, type Change, type Edit } from './database'
import { classify, create, day, grades, num, review, shift, type Row } from './model'

export type Scheduled = { problem: Row; minutes: number; lastGrade: string }
export type ForecastDay = { date: string; items: Scheduled[]; minutes: number }

function median(times: number[]) {
  const values = [...times].sort((a, b) => a - b)
  const mid = Math.floor(values.length / 2)
  return Math.max(1, Math.round((values[mid] + values[Math.floor((values.length - 1) / 2)]) / 2))
}

export function schedule(problems: Row[], revisions: Row[], today = day()) {
  const recent = new Map<string, number[]>()
  const lastGrade = new Map<string, string>()
  const times: number[] = []
  for (const r of [...revisions]
    .filter((r) => r.date <= today)
    .sort((a, b) => b.date.localeCompare(a.date))) {
    if (!lastGrade.has(r.problem) && grades.includes(r.grade)) lastGrade.set(r.problem, r.grade)
    const minutes = num(r.minutes)
    if (minutes <= 0) continue
    if (times.length < 15) times.push(minutes)
    const list = recent.get(r.problem) || []
    if (list.length < 5) list.push(minutes)
    recent.set(r.problem, list)
  }
  const fallback = times.length ? median(times) : 10
  const all = problems
    .filter((p) => p.next)
    .sort((a, b) => a.next.localeCompare(b.next) || a.title.localeCompare(b.title))
    .map((problem) => {
      const own = recent.get(problem.id)
      return {
        problem,
        minutes: own ? median(own) : fallback,
        lastGrade: lastGrade.get(problem.id) || '',
      }
    })
  const week = Array.from({ length: 7 }, (_, i) => {
    const date = shift(today, i)
    const items = all.filter(({ problem: p }) => (i === 0 ? p.next <= today : p.next === date))
    return { date, items, minutes: items.reduce((total, item) => total + item.minutes, 0) }
  })
  return { week, all, fallback, overdue: all.filter(({ problem: p }) => p.next < today).length }
}

export function lineup(items: Scheduled[], budget: number, focus: string, topic: string) {
  let minutes = 0
  const chosen = items.filter(({ problem: p, minutes: cost, lastGrade }) => {
    if (topic && p.topic !== topic) return false
    if (focus === 'Assisted' && classify(p) !== 'Assisted') return false
    if (focus === 'Difficult recall' && !['Hard', 'Again'].includes(lastGrade)) return false
    if (minutes + cost > budget) return false
    minutes += cost
    return true
  })
  return { chosen, minutes }
}

// Calendar text is untrusted user data. Fold at UTF-8 byte boundaries per RFC 5545.
function escapeText(value: string) {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r\n?|\n/g, '\\n')
    .replace(/[,;]/g, '\\$&')
}
function fold(line: string) {
  const encoder = new TextEncoder()
  let result = '',
    width = 0
  for (const char of line) {
    const bytes = encoder.encode(char).length
    if (width + bytes > 75) {
      result += '\r\n '
      width = 1
    }
    result += char
    width += bytes
  }
  return result
}
export function calendar(days: ForecastDay[], account: string, titles: boolean, now = new Date()) {
  const stamp = now
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d+Z$/, 'Z')
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//DSA Forge//Revision calendar//EN',
    'CALSCALE:GREGORIAN',
  ]
  for (const { date, items, minutes } of days) {
    if (!items.length) continue
    const key = uuid(account + '/' + date, 'b5d5eec6-a828-4dad-a42d-aa4fef2d40cb')
    const description = [
      'Open DSA Forge and go to Revisions.',
      ...(titles ? items.map((i) => i.problem.title) : []),
    ]
    lines.push(
      'BEGIN:VEVENT',
      'UID:' + key + '@dsa-forge',
      'DTSTAMP:' + stamp,
      'DTSTART;VALUE=DATE:' + date.replaceAll('-', ''),
      'DTEND;VALUE=DATE:' + shift(date, 1).replaceAll('-', ''),
      'SUMMARY:DSA Forge · ' +
        items.length +
        (items.length === 1 ? ' review' : ' reviews') +
        ' · ~' +
        minutes +
        ' min',
      'DESCRIPTION:' + escapeText(description.join('\n')),
      'TRANSP:TRANSPARENT',
      'END:VEVENT',
    )
  }
  return [...lines, 'END:VCALENDAR', ''].map(fold).join('\r\n')
}

export function revisionEdits(
  p: Row,
  base: Change[],
  code: string,
  grade: string,
  seconds: number,
  date = day(),
): Edit[] {
  const updated = review(p, grade, date)
  const attempt = create('revision', {
    title: p.title,
    problem: p.id,
    topic: p.topic || '',
    grade,
    code,
    date,
    minutes: String(Math.max(1, Math.round(seconds / 60))),
    seconds: String(seconds),
    next: updated.next,
  })
  return [{ value: updated, base }, { value: attempt }]
}

export type Sprint = {
  id: string
  budget: number
  items: { id: string; op: string; title: string }[]
  done: { grade: string; seconds: number; next: string }[]
  code: string
  revealed: boolean
  seconds: number
}
export const sprintKey = 'review-sprint-v1'
export function buildSprint(items: Scheduled[], map: Map<string, Change[]>, budget: number): Sprint {
  return {
    id: crypto.randomUUID(),
    budget,
    done: [],
    code: '',
    revealed: false,
    seconds: 0,
    items: items.map(({ problem: p }) => ({ id: p.id, title: p.title, op: map.get(p.id)![0].op })),
  }
}

// A grade, its next date and the next card all commit together. Multiple tabs share this draft.
export async function storeSprint(
  db: ForgeDB,
  previous: Sprint | null,
  next: Sprint | null,
  edits: Edit[] = [],
) {
  await db.transaction('rw', db.meta, db.changes, async () => {
    const stored = await db.meta.get(sprintKey)
    if (stored?.value !== (previous ? JSON.stringify(previous) : undefined))
      throw Error('The session changed in another tab. Copy your notes and reopen Revisions.')
    if (edits.length) {
      const item = previous!.items[previous!.done.length]
      const current = heads(await db.changes.where('record').equals(item.id).toArray()).get(item.id)
      if (current?.length !== 1 || current[0].op !== item.op || current[0].deleted)
        throw Error('This problem changed. Skip it and review its latest version separately.')
      await db.commit(edits)
    }
    if (next) await db.meta.put({ key: sprintKey, value: JSON.stringify(next) })
    else await db.meta.delete(sprintKey)
  })
}
