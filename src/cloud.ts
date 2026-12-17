import { initializeApp } from 'firebase/app'
import {
  getAuth,
  GoogleAuthProvider,
  connectAuthEmulator,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
} from 'firebase/auth'
import {
  getFirestore,
  doc,
  collection,
  query,
  where,
  orderBy,
  onSnapshot,
  serverTimestamp,
  connectFirestoreEmulator,
  runTransaction,
  writeBatch,
  getDocsFromServer,
  Timestamp,
  type Unsubscribe,
} from 'firebase/firestore'
import { type ForgeDB, type Change } from './database'
import { liveQuery } from 'dexie'

export { signOut, onAuthStateChanged } from 'firebase/auth'
export const emulator = import.meta.env.MODE === 'emulator'
const cfg = emulator
  ? { projectId: 'demo-forge', apiKey: 'demo-key', authDomain: 'localhost', appId: 'demo-app' }
  : {
      projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
      apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
      authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
      appId: import.meta.env.VITE_FIREBASE_APP_ID,
    }
const app = Object.values(cfg).every(Boolean) ? initializeApp(cfg) : null
export const auth = app ? getAuth(app) : null
const cloud = app ? getFirestore(app) : null
if (emulator && auth && cloud) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
  connectFirestoreEmulator(cloud, '127.0.0.1', 8181)
}
export async function login(email = '') {
  if (!auth)
    throw Error('Firebase is unconfigured. Connect a Firebase web app to enable Google sign-in.')
  if (emulator) {
    try {
      await signInWithEmailAndPassword(auth, email, 'emulator-only')
    } catch {
      await createUserWithEmailAndPassword(auth, email, 'emulator-only')
    }
  } else await signInWithPopup(auth, new GoogleAuthProvider())
}
export function requireAccount(uid: string) {
  if (!cloud || auth?.currentUser?.uid !== uid) throw Error('Sign in again to sync')
  return {
    store: cloud,
    user: doc(cloud, 'users', uid),
    events: collection(cloud, 'users', uid, 'events'),
  }
}
export type State = 'Synchronizing' | 'Synced' | 'Offline' | 'Sync failed' | 'Cloud reset' | 'Local only'
export function synchronize(db: ForgeDB, report: (s: State, message?: string) => void) {
  const { store, user, events } = requireAccount(db.account)
  let stopped = false,
    failed = false,
    uploading = false,
    received = false,
    repeat = false
  const subscriptions: Unsubscribe[] = []
  const stop = () => {
    stopped = true
    subscriptions.forEach((fn) => fn())
  }
  const fail = (e: unknown) => {
    if (!stopped && !failed) {
      failed = true
      report('Sync failed', String(e))
    }
  }
  const reset = () => {
    if (!stopped) {
      stop()
      report('Cloud reset', 'Cloud data was erased. Export your local copy before clearing this device.')
    }
  }
  async function start() {
    report('Synchronizing')
    const epoch = await runTransaction(store, async (tx) => {
      const snap = await tx.get(user)
      if (snap.exists()) return snap.get('epoch') as string
      const id = crypto.randomUUID()
      tx.set(user, { epoch: id })
      return id
    })
    if (stopped) return
    const saved = await db.meta.get('epoch')
    if (saved && saved.value !== epoch) return reset()
    await db.meta.put({ key: 'epoch', value: epoch })
    const cursor = await db.meta.get('cursor')
    if (stopped) return
    subscriptions.push(
      onSnapshot(
        user,
        (s) => {
          if (s.exists() && s.get('epoch') !== epoch) reset()
        },
        fail,
      ),
    )
    // Immutable operations have stable IDs. A retried transaction only acknowledges the existing document.
    async function drain() {
      if (stopped || failed || !received) return
      if (uploading) {
        repeat = true
        return
      }
      uploading = true
      try {
        do {
          repeat = false
          // Eight maximum-sized payloads leave room for protocol overhead within the request limit.
          const batch = await db.changes.where('pending').equals(1).limit(8).toArray()
          if (!batch.length) break
          report('Synchronizing')
          const refs = batch.map((c) => doc(events, c.op))
          await runTransaction(store, async (tx) => {
            const existing = await Promise.all(refs.map((r) => tx.get(r)))
            batch.forEach(({ pending: _pending, ...c }, i) => {
              const payload = JSON.stringify(c)
              if (!existing[i].exists()) tx.set(refs[i], { epoch, payload, received: serverTimestamp() })
              else if (existing[i].get('payload') !== payload || existing[i].get('epoch') !== epoch)
                throw Error('Conflicting operation ID')
            })
          })
          if (stopped) return
          await db.changes
            .where('op')
            .anyOf(batch.map((b) => b.op))
            .modify({ pending: 0 })
          repeat = true
        } while (repeat && !stopped && !failed)
        if (!stopped && !failed) {
          await db.meta.put({ key: 'last', value: new Date().toISOString() })
          report('Synced')
        }
      } catch (e) {
        fail(e)
      } finally {
        uploading = false
        if (repeat && !failed && !stopped) void drain()
      }
    }
    const sub = liveQuery(() => db.changes.where('pending').equals(1).count()).subscribe({
      next: (n) => {
        if (n) void drain()
      },
      error: fail,
    })
    subscriptions.push(() => sub.unsubscribe())
    const startAt = cursor
      ? new Timestamp(...(JSON.parse(cursor.value) as [number, number]))
      : new Timestamp(0, 0)
    // Advance the cursor only after all operations in a server snapshot are durable.
    let chain = Promise.resolve()
    subscriptions.push(
      onSnapshot(
        query(events, where('received', '>=', startAt), orderBy('received')),
        { includeMetadataChanges: true },
        (snapshot) => {
          if (stopped || failed || snapshot.metadata.fromCache || snapshot.metadata.hasPendingWrites)
            return
          chain = chain
            .then(async () => {
              if (stopped || failed) return
              const docs = snapshot.docs.filter((s) => s.get('epoch') === epoch)
              const items: Change[] = []
              const stored = await db.changes.bulkGet(docs.map((s) => s.id))
              for (const [index, s] of docs.entries()) {
                if (stored[index]) continue
                const c = JSON.parse(s.get('payload'))
                if (c.op !== s.id || c.value.id !== c.record) throw Error('Invalid cloud version')
                items.push(c)
              }
              if (items.length) await db.receive(items)
              const latest = docs.at(-1)?.get('received') as Timestamp | undefined
              if (latest)
                await db.transaction('rw', db.meta, async () => {
                  const key = 'cursor'
                  const previous = await db.meta.get(key)
                  if (previous) {
                    const [seconds, nanos] = JSON.parse(previous.value)
                    if (
                      seconds > latest.seconds ||
                      (seconds === latest.seconds && nanos >= latest.nanoseconds)
                    )
                      return
                  }
                  await db.meta.put({ key, value: JSON.stringify([latest.seconds, latest.nanoseconds]) })
                })
              received = true
              void drain()
            })
            .catch(fail)
        },
        fail,
      ),
    )
  }
  start().catch(fail)
  return stop
}
export async function eraseRemote(db: ForgeDB, backup: Change[]) {
  const { store, user, events } = requireAccount(db.account)
  const old = (await db.meta.get('epoch'))?.value
  if (!old) throw Error('Sync first.')
  const saved = new Set(backup.map((c) => c.op))
  const remote = await getDocsFromServer(events)
  async function protectNewVersions(docs: typeof remote.docs) {
    const additional = docs.filter((s) => s.get('epoch') === old && !saved.has(s.id))
    if (additional.length) {
      await db.receive(additional.map((s) => JSON.parse(s.get('payload'))))
      throw Error(
        'Another device uploaded records during erasure. They have been saved locally. Retry to include them in your backup.',
      )
    }
  }
  await protectNewVersions(remote.docs)
  const epoch = await runTransaction(store, async (tx) => {
    const current = (await tx.get(user)).get('epoch')
    if (old !== current) return current
    const fresh = crypto.randomUUID()
    tx.set(user, { epoch: fresh })
    return fresh
  })
  const all = await getDocsFromServer(events)
  const stale = all.docs.filter(
    (s) => s.get('epoch') === old && s.get('epoch') !== epoch && saved.has(s.id),
  )
  await protectNewVersions(all.docs)
  for (let i = 0; i < stale.length; i += 10) {
    const batch = writeBatch(store)
    stale.slice(i, i + 10).forEach((s) => batch.delete(s.ref))
    await batch.commit()
  }
}
