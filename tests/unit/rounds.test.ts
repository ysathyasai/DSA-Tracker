import 'fake-indexeddb/auto'
import { test, expect } from 'vitest'
import { challenges, customExample, trace } from '../../src/challenges'
import { ForgeDB, heads, live } from '../../src/database'
import { stats } from '../../src/model'
import {
  begin,
  contest,
  draftKey,
  draw,
  hits,
  practiceQueue,
  readRound,
  report,
  results,
  saveDraft,
  spent,
  switchTo,
} from '../../src/rounds'
import { archive, parseFile } from '../../src/transfer'

const byKey = (key: string) => challenges.find((c) => c.key === key)!
test('all sample outputs and playback highlights match the problem statements', () => {
  const expected: Record<string, number[]> = {
    climb: [7, 0, 5],
    repeat: [3, 1, -1],
    cutoff: [2, 3, 0],
    energy: [6, -2, 0],
    laps: [8, -4, 11],
    balance: [3, 6, 3],
    signal: [21, 5, 0],
    mural: [10, 12, 4],
  }
  for (const c of challenges) {
    const outputs = c.examples.map((e) => {
      const { frames, answer } = trace(c, e)
      expect(frames.length).toBeGreaterThan(0)
      expect(frames.every((f) => f.indices.every((i) => i >= 0 && i < e.values.length))).toBe(true)
      return answer
    })
    expect(outputs, c.key).toEqual(expected[c.key])
  }
})
test('custom replays handle invalid input, ties, negatives and boundaries', () => {
  const parse = (key: string, s: string, k = '') => customExample(byKey(key), s, k)
  for (const s of ['', ',1', '1,', '-', '1,,2', '0x1', '1.5', '1e2', '1000001', '1 '.repeat(25)])
    expect(typeof parse('energy', s)).toBe('string')
  expect(parse('energy', '-1,  0 2')).toEqual({ values: [-1, 0, 2] })
  expect(parse('cutoff', '1 1 1', '1')).toEqual({ values: [1, 1, 1], k: 1 })
  expect(parse('cutoff', '4,3', '4')).toMatch(/sorted/)
  expect(parse('mural', '2,-1')).toMatch(/nonnegative/)
  expect(parse('laps', '2,1', '3')).toMatch(/length/)
  expect(parse('balance', '0', '')).toMatch(/integer/)
})
test('optimized traces agree with exhaustive answers on short arrays', () => {
  for (let code = 0; code < 243; code++) {
    const a = Array.from({ length: 5 }, (_, i) => (Math.floor(code / 3 ** i) % 3) - 1)
    const heights = a.map((x) => x + 1)
    const sorted = [...a].sort((x, y) => x - y)
    const ranges = a.flatMap((_, l) =>
      a.slice(l).map((_, i) => ({ l, r: l + i, sum: a.slice(l, l + i + 1).reduce((s, x) => s + x, 0) })),
    )
    const run = (key: string, values = a, k?: number) => trace(byKey(key), { values, k }).answer
    expect(run('energy')).toBe(Math.max(...ranges.map((x) => x.sum)))
    expect(run('climb')).toBe(Math.max(...ranges.map(({ l, r }) => a[r] - a[l])))
    expect(run('repeat')).toBe(a.findIndex((x, i) => a.indexOf(x) < i))
    expect(run('signal', heights)).toBe(
      Math.max(...ranges.map(({ l, r }) => (r - l) * Math.min(heights[l], heights[r]))),
    )
    expect(run('mural', heights)).toBe(
      Math.max(...ranges.map(({ l, r }) => (r - l + 1) * Math.min(...heights.slice(l, r + 1)))),
    )
    for (let k = -2; k <= 2; k++) {
      expect(run('cutoff', sorted, k)).toBe(a.filter((x) => x < k).length)
      expect(run('balance', a, k)).toBe(ranges.filter((x) => x.sum === k).length)
      expect(run('laps', a, k + 3)).toBe(
        Math.max(...ranges.filter(({ l, r }) => r - l + 1 === k + 3).map((x) => x.sum)),
      )
    }
  }
})
test('blind contests include one easy task and split elapsed seconds exactly up to expiry', () => {
  const tasks = draw([], true)
  expect(new Set(tasks).size).toBe(3)
  expect(tasks.filter((t) => t.difficulty === 'Easy')).toHaveLength(1)
  let r = begin(tasks, 2, 100)
  r = switchTo(r, 1, 10100)
  r = switchTo(r, 0, 30999)
  r = switchTo(r, 1, 50999)
  r = switchTo(r, -1, 150000)
  expect(r.scan).toBe(10)
  expect(r.work.map((w) => w.seconds)).toEqual([20, 90, 0])
  expect(spent(r)).toBe(120)
  expect(report(r).missed.length).toBe(1)
  const row = contest(r)
  expect(row.solved).toBe('0')
  expect(stats([row]).minutes()).toBe(2)
  expect(readRound(row.round)).toEqual(r)
  expect(readRound('invalid')).toBeUndefined()
  expect(readRound(JSON.stringify({ ...r, work: [{ key: 'obsolete' }] }))).toBeUndefined()
})
test('blank guesses never earn zero answers, retries depend on the latest unaided solve', () => {
  const r = begin([byKey('climb')], 10, 100)
  const w = r.work[0]
  w.predictions = ['7', '', '5']
  expect(hits(w)).toBe(2)
  w.predictions[1] = '0'
  expect(report(r).done).toHaveLength(0)
  const old = contest(r)
  w.solved = true
  w.hint = true
  r.started = 200
  const assisted = contest(r)
  expect(practiceQueue(results([assisted, old]))).toEqual([byKey('climb')])
  r.started = 300
  w.hint = false
  w.outsideHelp = true
  expect(practiceQueue(results([contest(r)]))).toEqual([byKey('climb')])
  w.outsideHelp = false
  expect(practiceQueue(results([assisted, contest(r), old]))).toEqual([])
  expect(draw(results([old]), false)[0].key).not.toBe('climb')
})
test('a stale tab cannot overwrite a draft or double-finish it, and the backup preserves the review', async () => {
  const db = new ForgeDB(crypto.randomUUID())
  const r = begin([byKey('energy')], 10)
  await saveDraft(db, null, r)
  const modified = { ...r, work: [{ ...r.work[0], code: 'int best = -1;' }] }
  await saveDraft(db, r, modified)
  await expect(saveDraft(db, r, null, contest(r))).rejects.toThrow(/another tab/)
  expect(await db.changes.count()).toBe(0)
  await expect(
    saveDraft(db, modified, null, { ...contest(modified), notes: 'x'.repeat(850000) }),
  ).rejects.toThrow(/850 KB/)
  expect(readRound((await db.meta.get(draftKey))!.value)).toEqual(modified)
  await saveDraft(db, modified, null, contest(modified))
  expect(await db.meta.get(draftKey)).toBeUndefined()
  await expect(saveDraft(db, modified, null, contest(modified))).rejects.toThrow(/another tab/)
  const changes = await db.changes.toArray()
  expect(changes).toHaveLength(1)
  expect(changes[0].pending).toBe(1)
  const restored = parseFile(archive(changes), 'json', 'contest', [])
  expect(results(live(heads(restored.changes)))[0].round).toEqual(modified)
  await db.delete()
})
