import 'fake-indexeddb/auto'
import { expect, test } from 'vitest'
import { ForgeDB, heads, live } from '../../src/database'
import { create, matches, type Row } from '../../src/model'
import { ProblemIndex } from '../../src/problemIndex'
import { archive, parseFile } from '../../src/transfer'

test('indexed checks preserve platform, ID and name matching in either import order', () => {
  const rows: Row[] = []
  for (const platform of ['LeetCode', 'leet-code', 'Other', ''])
    for (const external of ['A1', 'a-1', '2', ''])
      for (const title of ['Two Sum', 'two-sum', 'Other title', '和'])
        rows.push(create('problem', { platform, external, title }))
  for (const first of rows) {
    const index = new ProblemIndex()
    index.add(first)
    expect(index.hasOther(first)).toBe(false)
    for (const next of rows) expect(index.hasOther(next)).toBe(first !== next && matches(first, next))
  }
})

test('import retains different numbered problems and skips exact repeat contests', () => {
  const rows = [
    { title: 'Sum', external: '1' },
    { title: 'Sum', external: '2' },
    { title: 'Sum' },
    { kind: 'contest', title: 'Mock', date: '2026-01-01', rank: 10 },
    { kind: 'contest', title: 'Mock', date: '2026-01-01', rank: 12 },
    { kind: 'contest', title: 'Mock', date: '2026-01-02', rank: 12 },
  ]
  const parsed = parseFile(JSON.stringify(rows), 'json', 'problem', [])
  expect(parsed.records.map((r) => r.title)).toEqual(['Sum', 'Sum', 'Mock', 'Mock'])
  expect(parsed.skipped).toBe(2)
})

test('a batch can be restored once, with linked revisions and no extra uploads on replay', async () => {
  const db = new ForgeDB(crypto.randomUUID())
  try {
    const rows = Array.from({ length: 250 }, (_, i) => ({
      platform: 'Other',
      external: String(i),
      title: 'Entry ' + i,
      revisions: [{ date: '2026-01-01', grade: 'Good' }],
    }))
    const parsed = parseFile(JSON.stringify(rows), 'json', 'problem', [])
    await db.commit(parsed.records.map((value) => ({ value })))
    const saved = await db.changes.toArray()
    expect(saved).toHaveLength(500)
    expect(saved.every((r) => r.pending === 1)).toBe(true)
    await db.receive(saved)
    const current = await db.changes.toArray()
    expect(current.every((r) => r.pending === 0)).toBe(true)
    const again = parseFile(archive(saved), 'json', 'problem', current)
    expect(again.changes).toHaveLength(0)
    expect(again.skipped).toBe(500)
    const map = heads(current)
    for (const r of live(map).filter((r) => r.kind === 'revision'))
      expect(map.get(r.problem)?.[0].value.title).toBe(r.title)
  } finally {
    await db.delete()
  }
})
