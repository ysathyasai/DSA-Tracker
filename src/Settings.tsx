import { PagedList } from './PagedList'
import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { android } from './device'
import { Download, FileUp, RefreshCw, Cloud, ChevronRight, LogOut } from 'lucide-react'
import { archive, download, csv, parseFile, codeforces, type Preview } from './transfer'
import { type Kind, type Row } from './model'
import { type ForgeDB, type Change } from './database'
import { Panel, Heading, Modal, Field, useForge, go, type Dialog } from './ui'

async function backup(db: ForgeDB, changes: Change[]) {
  const saved = await download(archive(changes))
  if (android && saved) {
    await db.meta.put({ key: 'lastBackup', value: Date.now() + '/' + changes.length })
  }
  return saved
}

function DeviceStorage() {
  const { db, changes } = useForge()
  const last = useLiveQuery(() => db.meta.get('lastBackup'), [db])
  const [time, count] = last?.value.split('/').map(Number) ?? [0, 0]
  const added = changes.length - count
  return (
    <>
      <p>
        This edition saves your work offline. Export a JSON backup before uninstalling or clearing app
        data.
      </p>
      {time ? (
        <p>
          Last backup · {new Date(time).toLocaleString()}
          <br />
          {added === 0
            ? 'All saved versions included'
            : added === 1
              ? '1 change since backup'
              : added + ' changes since backup'}
        </p>
      ) : (
        <p>Import a backup on another device to transfer your progress.</p>
      )}
      <button className="primary" onClick={() => backup(db, changes)}>
        <Download />
        Back up now
      </button>
    </>
  )
}

function Account() {
  const { cloud, user, changes, state, message, last, retry, close, online, map } = useForge()
  const auth = cloud?.auth
  const emulator = cloud?.emulator
  const [email, set] = useState('')
  const [error, fail] = useState('')
  const [busy, wait] = useState(false)
  const pending = changes.filter((c) => c.pending).length
  const n = [...map.values()].filter((c) => c.length > 1).length
  if (android) return <DeviceStorage />
  async function connect() {
    if (!cloud) return
    wait(true)
    try {
      if (user && auth) {
        await cloud.signOut(auth)
      } else await cloud.login(email)
    } catch (e) {
      fail(String(e))
    } finally {
      wait(false)
    }
  }
  return (
    <>
      <div className="line">
        <b>{user?.email || 'Local workspace'}</b>
        <span className="actions">
          <Cloud />
          {state}
        </span>
      </div>
      {user ? (
        <>
          <p>
            {pending} pending changes · {n} conflicts
          </p>
          <p>Last successful sync · {last ? new Date(last).toLocaleString() : 'Never'}</p>
        </>
      ) : (
        <p>
          Local records stay on this device. To move them to an account, export a JSON backup, sign in
          and import it. Sign in with the same Google account on both devices.
        </p>
      )}
      {!auth && <p>Google sign-in requires Firebase configuration. Local storage is active.</p>}
      {emulator && !user && <Field label="Emulator email" value={email} set={set} />}
      {(error || message) && <p role="alert">{error || message}</p>}
      <div className="actions">
        <button className="primary" disabled={!auth || busy} onClick={connect}>
          {busy ? (
            'Connecting…'
          ) : user ? (
            <>
              <LogOut />
              Sign out
            </>
          ) : emulator ? (
            'Emulator sign in'
          ) : (
            'Sign in with Google'
          )}
        </button>
        {user && (
          <button className="secondary" disabled={!online} onClick={retry}>
            <RefreshCw />
            Sync now
          </button>
        )}
        <button
          className="secondary"
          onClick={() => {
            close()
            go('settings')
          }}
        >
          Manage data
        </button>
      </div>
    </>
  )
}
export function Settings() {
  const { open, settings, rows, changes, map, user, state, db, online } = useForge()
  const [historyOpen, showHistory] = useState(false)
  const conflicts = [...map.values()].filter((v) => v.length > 1)
  const trash = [...map.values()].filter((v) => v[0].deleted)
  async function clear() {
    if (
      !confirm(
        'Export your local archive and clear this device’s account cache? Unsynced records will be available only in the download. Unfinished mock rounds and guided review drafts will be lost.',
      )
    )
      return
    if (!(await backup(db, changes))) return
    await db.delete()
    location.reload()
  }
  return (
    <>
      <Heading
        title="Settings & data"
        description={
          android
            ? 'Backups, study preferences and recovery.'
            : 'Account, study preferences and recovery.'
        }
      />
      <div className="two">
        <Panel title={android ? 'On this device' : 'Account & sync'}>
          <Account />
        </Panel>
        <Panel title="Preferences">
          <p>
            {settings.name} · {settings.budget} minutes per day · {settings.weekly} per week
          </p>
          <button className="secondary" onClick={() => open('edit', settings)}>
            Edit preferences & mastery weights
          </button>
          {!android && <p>Search with Ctrl / ⌘ K · Log a problem with N</p>}
        </Panel>
      </div>
      <Panel title="Backup & migration">
        <p>
          JSON includes every version, deletion and conflict in this workspace. CSV exports current
          records. Finish any mock round or guided review before exporting to include your work. Imports
          preview changes and keep existing versions.
        </p>
        <div className="actions">
          <button className="primary" onClick={() => backup(db, changes)}>
            <Download />
            Export JSON
          </button>
          <button
            className="secondary"
            disabled={!rows.length}
            onClick={() => download(csv(rows), 'csv')}
          >
            Export CSV
          </button>
          <button className="secondary" onClick={() => open('import')}>
            <FileUp />
            Import records
          </button>
        </div>
        <p>
          LeetCode, CodeChef, HackerRank, Codeforces and GitHub support manual entries and file imports.
          {!android && ' Codeforces also supports public submissions via its API.'}
        </p>
      </Panel>
      <Panel title={'Conflicts · ' + conflicts.length}>
        {conflicts.map((v) => (
          <button className="line" key={v[0].record} onClick={() => open('conflict', v[0].value)}>
            {v[0].value.title} · {v.length} versions <ChevronRight />
          </button>
        ))}
        {!conflicts.length && <p>No competing edits.</p>}
      </Panel>
      <Panel title="Recovery">
        <p>Deleted records and earlier versions are kept in your version history.</p>
        {trash.map((v) => (
          <button className="line" key={v[0].record} onClick={() => open('versions', v[0].value)}>
            {v[0].value.title} · Deleted <ChevronRight />
          </button>
        ))}
        <details onToggle={(e) => showHistory(e.currentTarget.open)}>
          <summary>Browse all version histories</summary>
          {historyOpen && (
            <PagedList label="histories" items={[...map.values()]}>
              {(v) => (
                <button key={v[0].record} className="line" onClick={() => open('versions', v[0].value)}>
                  {v[0].value.title} · {v[0].value.kind}
                  <ChevronRight />
                </button>
              )}
            </PagedList>
          )}
        </details>
        {user && (
          <div className="actions">
            <button className="danger" disabled={!online} onClick={() => open('erase')}>
              {state === 'Cloud reset' ? 'Retry old data cleanup' : 'Delete cloud data'}
            </button>
            {state === 'Cloud reset' && (
              <button className="secondary" onClick={clear}>
                Clear old local cache
              </button>
            )}
          </div>
        )}
      </Panel>
    </>
  )
}

function Importer({ initial }: { initial: Kind }) {
  const { changes, db, close, notify } = useForge()
  const [snapshot, remember] = useState(0)
  const [preview, set] = useState<Preview>(),
    [error, fail] = useState(''),
    [kind, select] = useState(initial),
    [handle, type] = useState(''),
    [busy, wait] = useState(false)
  async function read(content: Promise<string>, format: string) {
    wait(true)
    fail('')
    set(undefined)
    try {
      const results = parseFile(await content, format, kind, changes)
      remember(changes.length)
      set(results)
    } catch (e) {
      fail(String(e))
    } finally {
      wait(false)
    }
  }
  async function restore() {
    if (!preview) return
    wait(true)
    try {
      const current = await db.changes.orderBy('updated').reverse().toArray()
      if (current.length !== snapshot) throw Error('Records changed. Preview your file again.')
      if (current.length && !(await backup(db, current))) return
      await db.transaction('rw', db.meta, db.changes, async () => {
        if ((await db.changes.count()) !== current.length) throw Error('Data changed. Retry the import.')
        await db.changes.bulkAdd(preview.changes)
        await db.commit(preview.records.map((value) => ({ value })))
      })
      notify('Import complete')
      close()
    } catch (e) {
      fail(String(e))
    } finally {
      wait(false)
    }
  }
  return (
    <>
      <p>
        Choose a DSA Forge JSON backup, a JSON array or a CSV with a title column. Dates use YYYY-MM-DD.
        Imported accepted submissions default to unknown assistance.
      </p>
      <Field
        label="File category"
        value={kind}
        options={['problem', 'contest', 'note', 'session', 'mistake']}
        set={(s) => {
          select(s as Kind)
          set(undefined)
        }}
      />
      <input
        type="file"
        aria-label="Select file"
        disabled={busy}
        accept=".json,.csv"
        onChange={(e) => {
          const file = e.target.files?.[0]
          if (file) void read(file.text(), file.name.toLowerCase().endsWith('.csv') ? 'csv' : 'json')
          e.target.value = ''
        }}
      />
      {!android && (
        <details>
          <summary>Codeforces public API</summary>
          <Field label="Handle" value={handle} set={type} />
          <button
            className="secondary"
            disabled={busy || !handle}
            onClick={() => read(codeforces(handle), 'json')}
          >
            Fetch last 100 submissions
          </button>
        </details>
      )}
      {error && <p role="alert">{error}</p>}
      {preview && (
        <>
          <h3>Import preview</h3>
          <p>
            {preview.records.length} records · {preview.changes.length} versions · {preview.skipped}{' '}
            duplicates skipped · {preview.collisions} conflicts after import
          </p>
          <details>
            <summary>Review records</summary>
            <PagedList
              label="import preview"
              items={[...preview.records, ...preview.changes.map((c) => c.value)]}
            >
              {(r, i) => (
                <p key={i}>
                  {r.kind} · {r.title}
                </p>
              )}
            </PagedList>
          </details>
          <p>
            Existing data will be backed up before import. Restoring older versions leaves newer history
            intact. Use Recovery to reactivate a deleted version.
          </p>
          <button
            className="primary"
            disabled={busy || !(preview.records.length + preview.changes.length)}
            onClick={restore}
          >
            Confirm import
          </button>
        </>
      )}
    </>
  )
}
function Versions({ row, conflict, base }: { row: Row; conflict: boolean; base: Change[] }) {
  const { changes, save, close, db } = useForge()
  const versions = conflict ? base : changes.filter((c) => c.record === row.id)
  const [candidate, set] = useState<Row>(row)
  const [selected, select] = useState<Change>()
  async function resolve(value: Row, deleted = false) {
    if (
      !confirm(
        (deleted ? 'Keep deletion of ' : conflict ? 'Resolve versions of ' : 'Restore ') +
          value.title +
          '? All previous versions will remain in history.',
      )
    )
      return
    if (!(await backup(db, changes))) return
    if (await save([{ value, deleted, base }])) close()
  }
  return (
    <>
      <p>{row.title} · Choose a version or combine fields. A backup downloads before saving.</p>
      {versions.map((c) => (
        <details key={c.op} open={conflict || undefined}>
          <summary>
            {c.deleted ? 'Deleted · ' : ''}v{c.revision} · {new Date(c.updated).toLocaleString()} ·{' '}
            {c.device.slice(0, 6)}
          </summary>
          <pre>{JSON.stringify(c.value, null, 2)}</pre>
          <div className="actions">
            <button
              className="secondary"
              onClick={() => {
                set(c.value)
                select(c)
              }}
            >
              Select version
            </button>
            {conflict && c.deleted && (
              <button className="danger" onClick={() => resolve(c.value, true)}>
                Keep deletion
              </button>
            )}
          </div>
        </details>
      ))}
      {selected && (
        <>
          <h3>
            Selected v{selected.revision} · {selected.device.slice(0, 6)}
          </h3>
          {conflict &&
            [...new Set(base.flatMap((c) => Object.keys(c.value)))]
              .filter(
                (k) => base.some((c) => c.value[k] !== candidate[k]) && !['id', 'kind'].includes(k),
              )
              .map((k) => (
                <Field
                  key={k}
                  type="textarea"
                  label={k}
                  value={candidate[k]}
                  set={(s) => set({ ...candidate, [k]: s })}
                />
              ))}
          <button className="primary" onClick={() => resolve(candidate)}>
            {conflict ? 'Save resolution' : 'Restore version'}
          </button>
        </>
      )}
    </>
  )
}
export function DataDialog({ dialog: d }: { dialog: Dialog }) {
  const { cloud, close, save, changes, db, notify, state, rows } = useForge()
  const [confirm, set] = useState('')
  const [busy, wait] = useState(false)
  const [error, fail] = useState('')
  const r = d.row
  const erase = d.type === 'erase'
  const titles: Record<string, string> = {
    account: android ? 'On this device' : 'Account & sync',
    import: 'Import records',
    versions: 'Version history',
    conflict: 'Resolve conflict',
    delete: 'Delete record',
    erase: 'Erase cloud data',
  }
  async function remove() {
    wait(true)
    try {
      if (!(await backup(db, changes))) return
      if (erase) {
        if (!cloud) return
        await cloud.eraseRemote(db, changes)
        notify('Cloud records erased. Clear the old local cache in Recovery.')
        close()
      } else if (r && (await save([{ value: r, deleted: true, base: d.base }]))) close()
    } catch (e) {
      fail(String(e))
    } finally {
      wait(false)
    }
  }
  return (
    <Modal title={titles[d.type]} close={close}>
      {d.type === 'account' && <Account />}
      {d.type === 'import' && <Importer initial={(d.text || 'problem') as Kind} />}
      {r && ['versions', 'conflict'].includes(d.type) && (
        <Versions row={r} conflict={d.type === 'conflict'} base={d.base || []} />
      )}
      {(erase || d.type === 'delete') && (
        <>
          <p>
            {erase
              ? 'Delete all cloud records including version history for this account. This keeps a reset marker to stop other devices from uploading old versions. Local copies must be cleared on each device.'
              : 'Move “' + r?.title + '” to Recovery? Linked history is preserved.'}
          </p>
          <p>A JSON backup of this workspace will download first.</p>
          {erase && state !== 'Cloud reset' && state !== 'Synced' && (
            <p>Finish syncing before erasing cloud records.</p>
          )}
          {erase && (
            <Field
              label={'Type DELETE to confirm · ' + rows.length + ' local records'}
              value={confirm}
              set={set}
            />
          )}
          <button
            className="danger"
            disabled={
              busy ||
              (erase &&
                (confirm !== 'DELETE' ||
                  !['Synced', 'Cloud reset'].includes(state) ||
                  (state === 'Synced' && changes.some((c) => c.pending))))
            }
            onClick={remove}
          >
            Confirm deletion
          </button>
          {error && <p role="alert">{error}</p>}
        </>
      )}
    </Modal>
  )
}
