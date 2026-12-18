import { v5 as uuid } from 'uuid'
import { android, saveDocument } from './device'
import { ProblemIndex } from './problemIndex'
import Papa from 'papaparse'
import { type Change, heads } from './database'
import {
  create,
  day,
  problemId,
  platforms,
  prepare,
  kinds,
  type Kind,
  type Row,
  normalize,
  outcomes,
} from './model'

export function archive(changes: Change[]) {
  return JSON.stringify(
    { version: 2, app: 'DSA Forge', exportedAt: new Date().toISOString(), changes },
    null,
    2,
  )
}
const exportTypes = {
  json: 'application/json',
  csv: 'text/csv',
  ics: 'text/calendar;charset=utf-8',
  txt: 'text/plain;charset=utf-8',
}
export async function download(content: string, ext: keyof typeof exportTypes = 'json') {
  if (android) return saveDocument(content, ext)
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([content], { type: exportTypes[ext] }))
  link.download = 'dsa-forge-' + new Date().toISOString().replace(/[:.]/g, '-') + '.' + ext
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 5000)
  return true
}
export function csv(rows: Row[]) {
  const columns = [...new Set(rows.flatMap((r) => Object.keys(r)))]
  return Papa.unparse(rows, { columns, escapeFormulae: true })
}
function obj(v: unknown): Record<string, unknown> {
  if (!v || typeof v !== 'object' || Array.isArray(v)) throw Error('Expected a record object')
  return v as Record<string, unknown>
}
function strings(item: unknown) {
  return Object.fromEntries(
    Object.entries(obj(item))
      .filter(([k, v]) => !['__proto__', 'constructor', 'prototype'].includes(k) && v != null)
      .map(([k, v]) => [k, typeof v === 'object' ? JSON.stringify(v) : String(v)]),
  ) as Record<string, string>
}
function validate(r: Row) {
  if (
    !kinds.includes(r.kind) ||
    !r.id ||
    !r.title?.trim() ||
    (r.id === 'settings' && r.kind !== 'settings')
  )
    throw Error('Missing valid kind, title or ID')
  if (
    r.kind === 'settings' &&
    (!r.name ||
      !Number.isFinite(+r.budget) ||
      !Number.isFinite(+r.weekly) ||
      !(+r.budget > 0) ||
      !(+r.weekly > 0))
  )
    throw Error('Invalid study settings')
  if (r.kind !== 'topic' && !r.date) throw Error('Missing date for ' + r.title)
  for (const d of [r.date, r.next])
    if (d && (!/^\d{4}-\d\d-\d\d$/.test(d) || day(new Date(d + 'T12:00')) !== d))
      throw Error('Expected a YYYY-MM-DD date for ' + r.title)
  if (r.url && !/^https?:\/\//i.test(r.url)) throw Error('Invalid problem URL')
  return r
}
function legacy(item: unknown, kind: Kind): Row[] {
  const raw = obj(item)
  const rec = strings(item)
  const title =
    rec.title ||
    rec.name ||
    rec.problemName ||
    rec.contestName ||
    rec.pattern ||
    rec.problem ||
    rec.topic ||
    rec.task ||
    rec.label ||
    rec.subject ||
    rec.question ||
    rec.category ||
    rec.description ||
    rec.content?.slice(0, 80)
  const data = Object.fromEntries(Object.entries(rec).filter(([, v]) => v !== ''))
  const r = create(kind, {
    ...data,
    title,
    date: (rec.date || rec.attemptedAt || rec.createdAt || day()).slice(0, 10),
  })
  if (kind === 'problem' || kind === 'attempt') {
    r.external = rec.external || rec.externalId || rec.externalProblemId || rec.problemId || ''
    r.url = rec.url || rec.link || ''
    r.platform =
      platforms.find((p) => normalize(p) === normalize(rec.platform)) || rec.platform || 'Other'
    r.code = rec.code || rec.solution || rec.cppSolution || ''
    r.next = (rec.next || rec.nextRevision || rec.nextReview || '').slice(0, 10)
    r.minutes = rec.minutes || rec.timeTaken || ''
    r.status = outcomes.includes(rec.status)
      ? rec.status
      : /^(ac|accepted|ok|solved|completed|true)$/i.test(rec.status || rec.verdict || rec.solved)
        ? outcomes[4]
        : 'Attempted'
    // Imported submissions need an explicit, native backup to retain evidence of independence.
    if ([outcomes[5], outcomes[6], outcomes[8]].includes(r.status) || rec.assistance === 'Independent')
      r.status = outcomes[4]
    delete r.assistance
    Object.assign(r, prepare(r))
  }
  if (kind === 'contest') {
    r.solved = rec.solved || rec.problemsSolved || ''
    r.maximum = rec.maximum || rec.maxScore || ''
    r.attempted = rec.attempted || rec.problemsAttempted || ''
  }
  if (kind === 'note') r.notes = rec.notes || rec.content || rec.body || ''
  if (!rec.id)
    r.id =
      kind === 'problem'
        ? problemId(r)
        : uuid(kind + JSON.stringify(raw), 'affd386b-85fe-43f9-8f05-9b116a9961a5')
  const children: Row[] = []
  if (kind === 'problem')
    for (const k of ['attempts', 'revisions', 'revisionHistory']) {
      if (Array.isArray(raw[k]))
        for (const child of raw[k]) {
          const details = typeof child === 'string' ? { date: child } : strings(child)
          children.push(
            ...legacy(
              { ...details, title: r.title, problem: r.id, topic: r.topic },
              k === 'attempts' ? 'attempt' : 'revision',
            ),
          )
        }
    }
  return [validate(r), ...children]
}
export interface Preview {
  records: Row[]
  skipped: number
  changes: Change[]
  collisions: number
}
export function parseFile(text: string, format: string, kind: Kind, current: Change[]): Preview {
  let incoming: Row[] = []
  const versions: Change[] = []
  if (format === 'csv') {
    const result = Papa.parse<Record<string, string>>(text, {
      header: true,
      skipEmptyLines: 'greedy',
      transformHeader: (s) =>
        s
          .trim()
          .replace(/[\s_-]+(.)/g, (_, c) => c.toUpperCase())
          .replace(/^./, (s) => s.toLowerCase()),
    })
    if (result.errors.length) throw Error(result.errors[0].message)
    incoming = result.data.flatMap((r) => legacy(r, (r.kind as Kind) || kind))
  } else {
    const input = JSON.parse(text)
    if (Array.isArray(input)) incoming = input.flatMap((r) => legacy(r, r.kind || kind))
    else if (input.app === 'DSA Forge' && input.version === 2) {
      if (!Array.isArray(input.changes)) throw Error('Backup has no version history')
      const seen = new Set<string>()
      for (const c of input.changes) {
        const value = validate(strings(c.value) as Row)
        if (new Blob([JSON.stringify(c)]).size > 850000) throw Error('Backup version exceeds 850 KB')
        if (
          typeof c.op !== 'string' ||
          !/^[0-9a-f-]{36}$/i.test(c.op) ||
          seen.has(c.op) ||
          typeof c.device !== 'string' ||
          c.record !== value.id ||
          !Number.isInteger(c.revision) ||
          !Number.isFinite(c.updated) ||
          typeof c.deleted !== 'boolean' ||
          !Array.isArray(c.parents) ||
          !c.parents.every((p: unknown) => typeof p === 'string')
        )
          throw Error('Invalid backup version')
        seen.add(c.op)
        versions.push({ ...c, value, pending: 1 })
      }
      const lookup = new Map(versions.map((c) => [c.op, c]))
      for (const c of versions)
        if (
          c.parents.some(
            (id) => lookup.get(id)?.record !== c.record || lookup.get(id)!.revision >= c.revision,
          )
        )
          throw Error('Incomplete or cyclic version history')
    } else {
      if (input.version && Number(input.version) !== 1) throw Error('Unsupported backup version')
      const data = obj(input.data || input)
      for (const k of kinds) {
        const values =
          data[k + 's'] ??
          (k === 'revision' ? data.revisionHistory : k === 'session' ? data.studySessions : undefined)
        if (Array.isArray(values)) incoming.push(...values.flatMap((r) => legacy(r, k)))
      }
      const settings = strings(data.settings || {})
      const budget =
        settings.budget ||
        settings.dailyMinutes ||
        settings.studyBudget ||
        data.studyBudget ||
        data.dailyMinutes
      if (budget)
        incoming.push(
          validate(
            create('settings', {
              id: 'settings',
              title: 'Preferences',
              budget: String(budget),
              weekly: settings.weekly || String(Number(budget) * 6),
              theme: settings.theme || 'Dark',
              name: settings.name || 'Sathya Sai',
            }),
          ),
        )
      if (!incoming.length) throw Error('Unrecognized or empty backup')
    }
  }
  const existing = heads(current)
  const known = new Map(current.map((c) => [c.op, c]))
  const records: Row[] = []
  const ignored = new Set<string>()
  let skipped = 0,
    collisions = 0
  const problems = new ProblemIndex()
  const ids = new Set<string>()
  const contests = new Set<string>()
  function remember(row: Row) {
    ids.add(row.id)
    problems.add(row)
    if (row.kind === 'contest') contests.add(row.date + ':' + row.title)
  }
  for (const group of existing.values()) for (const change of group) remember(change.value)
  for (const group of heads(versions).values()) {
    const row = group[0].value
    if (problems.hasOther(row)) ignored.add(row.id)
    else remember(row)
  }
  const changes = versions.filter((c) => {
    const old = known.get(c.op)
    if (old && JSON.stringify({ ...old, pending: 1 }) !== JSON.stringify(c))
      throw Error('A version ID has different content. Import cancelled.')
    if (old || ignored.has(c.record) || ignored.has(c.value.problem)) {
      skipped++
      return false
    }
    return true
  })
  for (const r of incoming) {
    if (
      ignored.has(r.problem) ||
      ids.has(r.id) ||
      problems.hasOther(r) ||
      (r.kind === 'contest' && contests.has(r.date + ':' + r.title))
    ) {
      skipped++
      ignored.add(r.id)
      continue
    }
    records.push(r)
    remember(r)
  }
  for (const v of heads([...current, ...changes]).values()) if (v.length > 1) collisions++
  return { records, changes, skipped, collisions }
}
export async function codeforces(handle: string) {
  const url = 'https://codeforces.com/api/user.status?count=100&handle=' + encodeURIComponent(handle)
  const res = await fetch(url)
  if (!res.ok) throw Error('Codeforces unavailable. Check handle or import an export.')
  const { result, status } = await res.json()
  if (status !== 'OK') throw Error('Check Codeforces handle')
  return JSON.stringify(
    result
      .map(
        (s: {
          problem: { contestId: number; index: string; name: string }
          creationTimeSeconds: number
          verdict: string
        }) => ({
          title: s.problem.name,
          platform: 'Codeforces',
          external: String(s.problem.contestId) + s.problem.index,
          date: day(new Date(s.creationTimeSeconds * 1000)),
          url:
            'https://codeforces.com/problemset/problem/' + s.problem.contestId + '/' + s.problem.index,
          verdict: s.verdict,
        }),
      )
      .sort(
        (a: { verdict: string }, b: { verdict: string }) =>
          Number(b.verdict === 'OK') - Number(a.verdict === 'OK'),
      ),
  )
}
