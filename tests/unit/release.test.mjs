import { test, expect, vi } from 'vitest'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { chooseProject, verifySpark, checkRelease, verifyBuild } from '../../scripts/spark.mjs'

const project = 'forge-unit-test'
const app = { projectId: project, appId: '1:555:web:abc', platform: 'WEB', state: 'ACTIVE' }
const config = { ...app, authDomain: project + '.firebaseapp.com', apiKey: 'test-value' }
const info = { projectId: project, billingEnabled: false, billingAccountName: '' }
const database = {
  name: 'projects/' + project + '/databases/(default)',
  databaseEdition: 'STANDARD',
  locationId: 'asia-south1',
  type: 'FIRESTORE_NATIVE',
}

function responses(overrides = {}) {
  const values = {
    ['cloudbilling.googleapis.com/v1/projects/' + project + '/billingInfo']: info,
    ['firebase.googleapis.com/v1beta1/projects/' + project + '/webApps/' + app.appId + '/config']:
      config,
    ['identitytoolkit.googleapis.com/admin/v2/projects/' + project + '/config']: {
      authorizedDomains: [project + '.web.app'],
    },
    ['identitytoolkit.googleapis.com/admin/v2/projects/' +
    project +
    '/defaultSupportedIdpConfigs/google.com']: { enabled: true },
    ['firestore.googleapis.com/v1/' + database.name]: database,
  }
  return vi.fn(async (host, path, fields) => {
    if (!values[host + path]) throw Error('Unexpected read')
    return overrides[fields] ?? values[host + path]
  })
}

test('discovery refuses ambiguity, demo projects and unrelated projects', () => {
  const match = { displayName: 'DSA Forge', projectId: project }
  expect(chooseProject('', [match])).toBe(project)
  expect(() => chooseProject('', [match, match])).toThrow(/found 2/)
  expect(() => chooseProject('', [{ ...match, displayName: 'Other' }])).toThrow(/found 0/)
  expect(() => chooseProject('demo-forge')).toThrow(/Invalid/)
  expect(() => chooseProject('forge.example')).toThrow(/Invalid/)
})

test('Spark checks reject paid, suspended, missing or mismatched billing states', async () => {
  for (const billing of [
    null,
    {},
    { ...info, billingEnabled: true },
    { ...info, billingAccountName: 'billingAccounts/test' },
    { ...info, projectId: 'wrong' },
  ])
    await expect(verifySpark(project, async () => billing)).rejects.toThrow(/Spark/)
  const denied = vi.fn(async () => {
    throw Error('Denied')
  })
  await expect(checkRelease(project, {}, [app], denied)).rejects.toThrow(/Denied/)
  expect(denied).toHaveBeenCalledTimes(1)
})
test('the selected registered web app supplies only the public build settings', async () => {
  const read = responses()
  const result = await checkRelease(project, {}, [app], read)
  expect(result.values).toEqual({
    VITE_FIREBASE_PROJECT_ID: project,
    VITE_FIREBASE_AUTH_DOMAIN: config.authDomain,
    VITE_FIREBASE_APP_ID: app.appId,
    VITE_FIREBASE_API_KEY: config.apiKey,
  })
  expect(result.location).toBe('asia-south1')
  expect(result.origin).toBe('https://' + project + '.web.app')
  expect(read).toHaveBeenCalledTimes(5)
  await expect(checkRelease(project, {}, [app, app], read)).rejects.toThrow(/unique/)
  await expect(
    checkRelease(project, { VITE_FIREBASE_API_KEY: 'conflict' }, [app], read),
  ).rejects.toThrow(/VITE_FIREBASE_API_KEY/)
  await expect(checkRelease(project, { VITE_FIREBASE_APP_ID: 'conflict' }, [app], read)).rejects.toThrow(
    /unique/,
  )
})
test('provider, domain and database configuration must all pass', async () => {
  const check = (overrides) => checkRelease(project, {}, [app], responses(overrides))
  await expect(check({ enabled: { enabled: false } })).rejects.toThrow(/Google sign-in/)
  await expect(check({ authorizedDomains: { authorizedDomains: ['other.web.app'] } })).rejects.toThrow(
    /Hosting domain/,
  )
  for (const invalid of [
    { databaseEdition: 'ENTERPRISE' },
    { name: 'wrong' },
    { type: 'DATASTORE_MODE' },
  ]) {
    await expect(
      check({ 'name,locationId,type,databaseEdition': { ...database, ...invalid } }),
    ).rejects.toThrow(/Firestore/)
  }
})
test('post-deploy checks cover the app shell and detect a 200 HTML fallback for a missing bundle', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'forge-release-'))
  const origin = 'https://forge-unit-test.web.app'
  try {
    mkdirSync(join(dir, 'assets'))
    const files = {
      'index.html': '<html>',
      'manifest.webmanifest': '{}',
      'sw.js': 'worker',
      'assets/main.js': 'app',
    }
    for (const [name, content] of Object.entries(files)) writeFileSync(join(dir, name), content)
    const read = async (url) =>
      new globalThis.Response(files[url.slice(origin.length + 1) || 'index.html'])
    expect(await verifyBuild(origin, dir, read)).toBe(5)
    files['assets/main.js'] = files['index.html']
    await expect(verifyBuild(origin, dir, read)).rejects.toThrow(/main.js/)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
