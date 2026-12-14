import { readFileSync } from 'node:fs'
import { beforeAll, afterAll, test } from 'vitest'
import {
  initializeTestEnvironment,
  assertSucceeds,
  assertFails,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing'
import { serverTimestamp } from 'firebase/firestore'
let env: RulesTestEnvironment
const epoch = crypto.randomUUID()
const path = 'users/test-owner/events/' + crypto.randomUUID()
beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-forge',
    firestore: { host: '127.0.0.1', port: 8181, rules: readFileSync('firestore.rules', 'utf8') },
  })
  await env.authenticatedContext('test-owner').firestore().doc('users/test-owner').set({ epoch })
}, 30000)
afterAll(async () => env.cleanup())
test('anonymous and other users cannot read, query or write owner records', async () => {
  for (const ctx of [env.unauthenticatedContext(), env.authenticatedContext('another')]) {
    const db = ctx.firestore()
    await assertFails(db.doc(path).get())
    await assertFails(db.collection('users/test-owner/events').get())
    await assertFails(db.doc(path).set({ payload: '{}', epoch, received: serverTimestamp() }))
    await assertFails(db.doc('users/test-owner').set({ epoch }))
  }
})
test('owner can append but cannot mutate history or replay after erasure', async () => {
  const db = env.authenticatedContext('test-owner').firestore()
  const ref = db.doc(path)
  await assertFails(ref.set({ payload: 'bad' }))
  await assertSucceeds(ref.set({ payload: '{}', epoch, received: serverTimestamp() }))
  await assertSucceeds(ref.get())
  await assertFails(ref.update({ payload: 'new' }))
  await assertFails(ref.delete())
  await db.doc('users/test-owner').set({ epoch: crypto.randomUUID() })
  await assertSucceeds(ref.delete())
  await assertFails(ref.set({ payload: '{}', epoch, received: serverTimestamp() }))
})
