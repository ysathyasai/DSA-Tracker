import 'fake-indexeddb/auto'
import { describe, test, expect } from 'vitest'
import { ForgeDB, heads, live } from '../../src/database'
import { problemId, create, prepare, review, day, shift, stats, mastery } from '../../src/model'
import { parseFile, csv, archive } from '../../src/transfer'
import { curriculum, practice, drills } from '../../src/library'
const problem = prepare(
  create('problem', {
    title: 'Two Sum',
    platform: 'LeetCode',
    external: '1',
    status: 'Solved independently',
    topic: 'Arrays',
    difficulty: 'Easy',
  }),
)
test('problem IDs stay compatible with previously synced records', () => {
  expect(problemId(problem)).toBe('352ca029-d1d5-5f10-850f-d8e0c61e63d3')
})
test('concurrent creation uses platform identity and a normalized fallback', () => {
  expect(problemId(problem)).toBe(problemId({ ...problem, title: 'Renamed', id: 'different' }))
  expect(problemId({ ...problem, external: '' })).toBe(
    problemId({ ...problem, external: '', title: 'Two-Sum' }),
  )
  expect(problemId({ ...problem, platform: 'Codeforces' })).not.toBe(problemId(problem))
})
test('calendar boundaries and grades', () => {
  expect(shift('2024-02-28', 1)).toBe('2024-02-29')
  const p = { ...problem, stage: '3', status: 'Mastered' }
  for (const [grade, days] of Object.entries({ Again: 1, Hard: 7, Good: 30, Easy: 60 }))
    expect(review(p, grade).next).toBe(shift(day(), days))
  expect(review(p, 'Again').status).toBe('Needs revision')
  expect(review({ ...p, stage: '6' }, 'Easy').stage).toBe('6')
})
test('assistance and effort counted once, streak and mastery gates', () => {
  const assisted = prepare({ ...problem, hints: '1' })
  expect(assisted.status).toBe('Solved with help')
  const attempt = create('attempt', { problem: problem.id, minutes: '20', date: shift(day(), -1) })
  const data = stats([problem, attempt, create('session', { minutes: '15' })])
  expect(data.streak).toBe(2)
  expect(data.minutes()).toBe(35)
  expect(data.activity).toHaveLength(2)
  const records = Array.from({ length: 100 }, () => ({ ...problem, id: crypto.randomUUID() }))
  expect(mastery(records, 'Arrays', create('settings')).score).toBeLessThan(80)
})
test('curriculum has a practice progression and training set', () => {
  expect(curriculum).toHaveLength(31)
  expect(drills).toHaveLength(18)
  for (const topic of curriculum) {
    expect(practice(topic).length).toBeGreaterThanOrEqual(3)
    expect(topic.code.length).toBeGreaterThan(10)
  }
})
describe('durable version graph', () => {
  test('restart, fork, merge, replay and tombstone', async () => {
    const db = new ForgeDB(crypto.randomUUID())
    await db.commit([{ value: problem }])
    db.close()
    await db.open()
    const original = await db.changes.toArray()
    expect(original[0].pending).toBe(1)
    await db.commit([
      { value: { ...problem, tags: 'a' }, base: original },
      { value: { ...problem, tags: 'b' }, base: original },
    ])
    const fork = await db.changes.toArray()
    const pair = heads(fork).get(problem.id)!
    expect(pair).toHaveLength(2)
    await db.receive(fork)
    await db.receive(fork)
    expect(await db.changes.count()).toBe(3)
    await db.commit([{ value: problem, base: pair, deleted: true }])
    expect(live(heads(await db.changes.toArray()))).toHaveLength(0)
    const restored = parseFile(archive(await db.changes.toArray()), 'json', 'problem', [])
    expect(restored.changes).toHaveLength(4)
    expect(heads(restored.changes).get(problem.id)![0].deleted).toBe(true)
    await db.delete()
  })
  test('duplicate failure rolls back the whole write', async () => {
    const db = new ForgeDB(crypto.randomUUID())
    await expect(
      db.commit([{ value: problem }, { value: { ...problem, id: crypto.randomUUID() } }]),
    ).rejects.toThrow(/already exists/)
    expect(await db.changes.count()).toBe(0)
    await db.delete()
  })
})
test('legacy backup migration preserves linked history, budget and notes', () => {
  const data = {
    version: 1,
    problems: [
      {
        id: 'a',
        name: 'Range sum',
        status: 'accepted',
        revisionHistory: [{ date: '2024-04-30', grade: 'Good' }],
      },
    ],
    notes: [{ title: 'DP', content: 'states' }],
    contests: [{ name: 'Final', rank: 4 }],
    drills: [{ pattern: 'DFS' }],
    studyBudget: 135,
  }
  const { records } = parseFile(JSON.stringify(data), 'json', 'problem', [])
  expect(records).toHaveLength(6)
  expect(records[0].assistance).toBe('Unknown')
  expect(records[1].problem).toBe('a')
  expect(records.find((r) => r.kind === 'settings')?.budget).toBe('135')
  expect(records.find((r) => r.kind === 'note')?.notes).toBe('states')
})
test('csv handles quotes, classification, dates, duplicate platform IDs and normalized names', () => {
  const input = csv([{ ...problem, title: 'A, B', code: 'cout << "hello";' }])
  const r = parseFile(input, 'csv', 'problem', []).records[0]
  expect(r.title).toBe('A, B')
  expect(r.assistance).toBe('Unknown')
  expect(r.code).toBe('cout << "hello";')
  const sample =
    'title,platform,external,status\nTwo Sum,LeetCode,1,Accepted\nOther title,LeetCode,1,OK\nTwo-Sum,LeetCode,,AC'
  const parsed = parseFile(sample, 'csv', 'problem', [])
  expect(parsed.skipped).toBe(2)
  expect(parsed.records[0].assistance).toBe('Unknown')
  expect(() => parseFile('name,date\nBad,2025-13-90', 'csv', 'problem', [])).toThrow()
})

test('study totals use inclusive date windows and keep same-day entries in input order', () => {
  const entries = [
    create('session', { title: 'First', date: '2026-01-01', minutes: '12' }),
    create('session', { title: 'Later', date: '2026-01-03', minutes: '99' }),
    create('session', { title: 'Second', date: '2026-01-01', minutes: '7' }),
    create('session', { title: 'Today', date: '2026-01-02', minutes: '20' }),
  ]
  const data = stats(entries, '2026-01-02')
  expect(data.minutes()).toBe(39)
  expect(data.minutes('2026-01-02')).toBe(20)
  expect(data.minutes('2026-01-01', '2026-01-01')).toBe(19)
  expect(data.minutes('2026-01-02', '2026-01-03')).toBe(119)
  expect(data.minutes('2026-01-04', '2026-01-04')).toBe(0)
  expect(data.days.get('2026-01-01')).toEqual([entries[0], entries[2]])
})
