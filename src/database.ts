import Dexie, { type Table } from 'dexie'
import type { Row } from './model'
import { ProblemIndex } from './problemIndex'

export interface Change {
  op: string
  record: string
  parents: string[]
  revision: number
  updated: number
  device: string
  deleted: boolean
  value: Row
  pending: 0 | 1
}
export type Edit = { value: Row; base?: Change[]; deleted?: boolean }
export type Metadata = { key: string; value: string; title?: string; problem?: string }
export class ForgeDB extends Dexie {
  changes!: Table<Change, string>
  meta!: Table<Metadata, string>
  constructor(public account: string) {
    super('forge-' + account)
    this.version(1).stores({ changes: 'op,record', meta: 'key' })
    this.version(2)
      .stores({ changes: 'op,record,pending,updated' })
      .upgrade((tx) =>
        tx
          .table('changes')
          .toCollection()
          .modify((c) => {
            c.pending ??= 1
          }),
      )
  }
  async startFocus(title: string, problem: string) {
    await this.transaction('rw', this.meta, async () => {
      if (Number((await this.meta.get('timer'))?.value)) throw Error('A timer is already running.')
      await this.meta.put({ key: 'timer', value: String(Date.now()), title, problem })
    })
  }

  async finishFocus(started: number, session: Row) {
    await this.transaction('rw', this.meta, this.changes, async () => {
      if (!started || Number((await this.meta.get('timer'))?.value) !== started)
        throw Error('This timer has already ended.')
      await this.commit([{ value: session }])
      await this.meta.delete('timer')
    })
  }

  async commit(edits: Edit[]) {
    return this.transaction('rw', this.changes, this.meta, async () => {
      let device = (await this.meta.get('device'))?.value
      if (!device) {
        device = crypto.randomUUID()
        await this.meta.put({ key: 'device', value: device })
      }
      const problems = new ProblemIndex()
      if (edits.some((e) => e.value.kind === 'problem' && !e.deleted)) {
        for (const row of live(heads(await this.changes.toArray()))) problems.add(row)
      }
      const batch: Change[] = []
      for (const { value, base = [], deleted = false } of edits) {
        if (!value.id || base.some((c) => c.record !== value.id)) throw Error('Invalid record identity')
        if (value.kind === 'problem' && !deleted) {
          if (problems.hasOther(value))
            throw Error('Problem already exists. Record an attempt instead.')
          problems.add(value)
        }
        const change: Change = {
          op: crypto.randomUUID(),
          record: value.id,
          parents: base.map((c) => c.op),
          revision: 1 + Math.max(0, ...base.map((c) => c.revision)),
          device,
          updated: Date.now(),
          deleted,
          value,
          pending: 1,
        }
        if (new Blob([JSON.stringify(change)]).size > 850000)
          throw Error('This record exceeds 850 KB. Shorten its text before saving.')
        batch.push(change)
      }
      if (batch.length) await this.changes.bulkAdd(batch)
    })
  }
  async receive(incoming: Change[]) {
    await this.transaction('rw', this.changes, async () => {
      for (const item of incoming) {
        const local = await this.changes.get(item.op)
        if (local && (local.record !== item.record || local.device !== item.device))
          throw Error('Version ID collision. Export a backup.')
        if (!local || local.pending) await this.changes.put({ ...item, pending: 0 })
      }
    })
  }
}
// Only explicitly superseded versions leave the set of competing heads.
export function heads(changes: Change[]) {
  const ancestors = new Set(changes.flatMap((c) => c.parents))
  const map = new Map<string, Change[]>()
  for (const c of changes)
    if (!ancestors.has(c.op)) {
      const list = map.get(c.record) || []
      list.push(c)
      list.sort(
        (a, b) =>
          Number(a.deleted) - Number(b.deleted) || b.revision - a.revision || a.op.localeCompare(b.op),
      )
      map.set(c.record, list)
    }
  return map
}
export function live(map: Map<string, Change[]>) {
  return [...map.values()].filter((a) => !a[0].deleted).map((a) => a[0].value)
}
