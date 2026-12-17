import 'fake-indexeddb/auto'
import { test, expect } from 'vitest'
import { create, day, prepare, shift, stats } from '../../src/model'
import { ForgeDB, heads, live } from '../../src/database'
import {
  buildSprint,
  calendar,
  lineup,
  revisionEdits,
  schedule,
  sprintKey,
  storeSprint,
} from '../../src/revisionPlan'
import { weeklyReport } from '../../src/weekly'

const today = '2028-02-27'
const make = (name: string, offset: number, topic = 'Arrays') =>
  prepare(
    create('problem', {
      title: name,
      topic,
      next: shift(today, offset),
      status: 'Solved independently',
    }),
  )

test('the forecast rolls overdue work into today, spans leap days and learns from recent reviews', () => {
  const p = make('Late', -2)
  const pending = make('Today', 0)
  const list = [make('Outside', 7), make('Last', 6), make('Leap day', 2), p, pending]
  const empty = schedule(list, [], today)
  expect(empty.fallback).toBe(10)
  expect(empty.overdue).toBe(1)
  expect(empty.week[0].items.map((i) => i.problem.title)).toEqual(['Late', 'Today'])
  expect(empty.week[2].date).toBe('2028-02-29')
  expect(empty.week[6].date).toBe('2028-03-04')
  expect(empty.week.map((d) => d.minutes)).toEqual([20, 0, 10, 0, 0, 0, 10])
  expect(p.next).toBe('2028-02-25')
  const history = [9, 7, 3, 11, 10, 95].map((m, i) =>
    create('revision', {
      title: p.title,
      problem: p.id,
      minutes: String(m),
      date: shift(today, -i),
      grade: i ? 'Good' : 'Again',
    }),
  )
  history.push(
    create('revision', { problem: p.id, minutes: '200', date: shift(today, 1), grade: 'Easy' }),
  )
  const learned = schedule(list, history, today)
  expect(learned.fallback).toBe(10)
  expect(learned.week[0].minutes).toBe(19)
  expect(learned.week[0].items[0].lastGrade).toBe('Again')
})

test('session plans respect time, recall history, assistance and topic', () => {
  const a = make('A', -3)
  const b = prepare({ ...make('B', -1, 'Trees'), hints: '1' })
  const c = make('C', 0)
  const due = [
    { problem: a, minutes: 25, lastGrade: 'Hard' },
    { problem: b, minutes: 6, lastGrade: 'Good' },
    { problem: c, minutes: 9, lastGrade: 'Again' },
  ]
  expect(lineup(due, 15, 'All due', '')).toEqual({ chosen: due.slice(1), minutes: 15 })
  expect(lineup(due, 30, 'All due', '').chosen).toEqual([due[0]])
  expect(lineup(due, 50, 'Assisted', '').chosen).toEqual([due[1]])
  expect(lineup(due, 40, 'Difficult recall', 'Arrays').chosen).toEqual([due[0], due[2]])
  expect(lineup(due, 5, 'All due', '').chosen).toEqual([])
})

test('iCalendar uses all-day local dates, stable IDs, escaped text and UTF-8 folding', () => {
  const p = make('Private 🌵'.repeat(12) + ',;\\\nEND:VEVENT', 0)
  p.code = 'secret code'
  const week = schedule([p, make('Another', -2)], [], today).week
  const plain = calendar(week, 'owner@example.test', false)
  expect(plain).not.toContain('Private')
  expect(plain).not.toContain('owner@example.test')
  expect(plain).toContain('DTSTART;VALUE=DATE:20280227\r\nDTEND;VALUE=DATE:20280228')
  expect(plain.match(/BEGIN:VEVENT/g)).toHaveLength(1)
  const named = calendar(week, 'owner@example.test', true)
  expect(named.match(/UID:.+/)?.[0]).toEqual(plain.match(/UID:.+/)?.[0])
  expect(named).not.toContain('secret code')
  expect(named.split('\r\n').every((s) => Buffer.byteLength(s) <= 75)).toBe(true)
  expect(named.match(/\r\nEND:VEVENT/g)).toHaveLength(1)
  expect(named.replaceAll('\r\n ', '')).toContain('Private 🌵'.repeat(12))
})

test('session grading persists one review, advances one schedule and rejects stale tab writes', async () => {
  const db = new ForgeDB(crypto.randomUUID())
  const p = make('Test', -1)
  await db.commit([{ value: p }])
  const map = heads(await db.changes.toArray())
  const s = buildSprint(schedule([p], [], today).week[0].items, map, 15)
  await storeSprint(db, null, s)
  const draft = { ...s, code: 'return x;' }
  await storeSprint(db, s, draft)
  await expect(storeSprint(db, s, null)).rejects.toThrow(/another tab/)
  const edits = revisionEdits(p, map.get(p.id)!, draft.code, 'Good', 123, today)
  await storeSprint(db, draft, null, edits)
  await expect(storeSprint(db, draft, null, edits)).rejects.toThrow(/another tab/)
  expect(await db.meta.get(sprintKey)).toBeUndefined()
  const data = stats(live(heads(await db.changes.toArray())), today)
  expect(data.problems[0].next).toBe(shift(today, 3))
  expect(data.revisions).toHaveLength(1)
  expect(data.revisions[0]).toMatchObject({
    grade: 'Good',
    seconds: '123',
    minutes: '2',
    code: draft.code,
  })
  await db.delete()
})

test('a stale problem or a failed write leaves the session draft recoverable without a phantom grade', async () => {
  const db = new ForgeDB(crypto.randomUUID())
  const p = make('Test', 0)
  await db.commit([{ value: p }])
  const map = heads(await db.changes.toArray())
  const s = buildSprint(schedule([p], [], today).week[0].items, map, 15)
  await storeSprint(db, null, s)
  const grade = (code: string) =>
    storeSprint(db, s, null, revisionEdits(p, map.get(p.id)!, code, 'Again', 33, today))
  await expect(grade('x'.repeat(900000))).rejects.toThrow(/850 KB/)
  expect(await db.changes.count()).toBe(1)
  await db.commit([{ value: { ...p, title: 'Changed remotely' }, base: map.get(p.id) }])
  await expect(grade('return 1;')).rejects.toThrow(/problem changed/)
  expect(JSON.parse((await db.meta.get(sprintKey))!.value)).toEqual(s)
  expect(await db.changes.count()).toBe(2)
  await db.delete()
})

test('weekly review uses disjoint local weeks and excludes future, duplicate and ungraded records', () => {
  const p = make('Test', 0)
  const rows = [
    { ...p, date: today, minutes: '30' },
    create('attempt', {
      ...p,
      id: crypto.randomUUID(),
      kind: 'attempt',
      problem: p.id,
      date: today,
      minutes: '30',
      code: 'private',
    }),
    create('attempt', { status: 'Accepted, assistance unknown', date: today }),
    create('attempt', { status: 'Solved with help', date: shift(today, -6), topic: 'Strings' }),
    create('session', { date: shift(today, -7), minutes: '45' }),
    create('session', { date: shift(today, 1), minutes: '100' }),
    create('revision', { date: today, grade: 'Again' }),
    create('revision', { date: today, grade: 'Hard' }),
    create('revision', { date: today }),
    create('drill', { date: today, title: 'Arrays', guess: 'Arrays' }),
    create('mistake', { date: today, category: 'Missed edge case' }),
  ]
  const report = weeklyReport(stats(rows, today).activity, today)
  expect(report.now).toMatchObject({
    active: 2,
    minutes: 30,
    attempts: 3,
    independent: 1,
    assisted: 1,
    unknown: 1,
    total: 2,
    recalled: 1,
    correct: 1,
    patterns: 1,
    missed: null,
  })
  expect(report.before.minutes).toBe(45)
  expect(report.tip.page).toBe('revisions')
  expect(report.text).not.toContain('private')
  expect(report.text).toContain('Missed edge case')
  expect(weeklyReport([...rows, create('contest', { date: today, missed: '2' })], today).tip.page).toBe(
    'mocks',
  )
  expect(weeklyReport([], today).tip.page).toBe('planner')
  expect(day(new Date(today + 'T12:00'))).toBe(today)
})

test('focus sessions recover after reopening and commit only once', async () => {
  const db = new ForgeDB(crypto.randomUUID())
  await db.startFocus('Binary search', 'p1')
  db.close()
  await db.open()
  const focus = await db.meta.get('timer')
  expect(focus).toMatchObject({ title: 'Binary search', problem: 'p1' })
  const start = Number(focus?.value)
  await expect(db.startFocus('Overlapping', '')).rejects.toThrow('already running')
  const session = create('session', { id: 'timer-' + start, title: 'Binary search', minutes: '12' })
  await expect(db.finishFocus(start, { ...session, title: 'X'.repeat(850001) })).rejects.toThrow(
    '850 KB',
  )
  expect(await db.meta.get('timer')).toEqual(focus)
  await db.finishFocus(start, session)
  expect(await db.meta.get('timer')).toBeUndefined()
  await expect(db.finishFocus(start, session)).rejects.toThrow('already ended')
  expect(await db.changes.count()).toBe(1)
  await db.delete()
})
