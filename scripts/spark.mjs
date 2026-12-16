import { Buffer } from 'node:buffer'
import { readFileSync, readdirSync } from 'node:fs'
import { join, relative, sep } from 'node:path'

export function chooseProject(project, projects = []) {
  if (!project) {
    const candidates = projects.filter(
      (p) => p.displayName === 'DSA Forge' && (!p.state || p.state === 'ACTIVE'),
    )
    if (candidates.length !== 1)
      throw Error('Expected one active DSA Forge project, found ' + candidates.length + '.')
    project = candidates[0].projectId
  }
  if (
    typeof project !== 'string' ||
    !/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(project) ||
    project.startsWith('demo-')
  )
    throw Error('Invalid production project ID.')
  return project
}

// Only read the billing association. A suspended billing account can report billingEnabled=false.
export async function verifySpark(project, get) {
  const info = await get(
    'cloudbilling.googleapis.com',
    '/v1/projects/' + project + '/billingInfo',
    'projectId,billingAccountName,billingEnabled',
  )
  if (info?.projectId !== project || info.billingEnabled !== false || info.billingAccountName)
    throw Error(
      'Cannot verify Spark. The target must have billing disabled and no linked billing account.',
    )
}

export async function checkRelease(project, configured, apps, get) {
  await verifySpark(project, get)
  const requested = configured.VITE_FIREBASE_APP_ID
  const matching = apps.filter(
    (a) =>
      a.platform === 'WEB' &&
      (!a.state || a.state === 'ACTIVE') &&
      a.projectId === project &&
      (!requested || a.appId === requested),
  )
  if (matching.length !== 1)
    throw Error('Cannot identify a unique registered web app for ' + project + '.')
  const app = matching[0]
  if (!/^1:\d+:web:[a-zA-Z0-9]+$/.test(app.appId)) throw Error('Invalid Firebase web app ID.')
  const sdk = await get(
    'firebase.googleapis.com',
    '/v1beta1/projects/' + project + '/webApps/' + app.appId + '/config',
    'projectId,appId,apiKey,authDomain',
  )
  if (sdk.projectId !== project || sdk.appId !== app.appId || !sdk.apiKey || !sdk.authDomain)
    throw Error('Web configuration does not match the selected Firebase project and app.')
  const values = {
    VITE_FIREBASE_PROJECT_ID: project,
    VITE_FIREBASE_APP_ID: app.appId,
    VITE_FIREBASE_AUTH_DOMAIN: sdk.authDomain,
    VITE_FIREBASE_API_KEY: sdk.apiKey,
  }
  for (const [key, value] of Object.entries(values)) {
    if (configured[key] && configured[key] !== value)
      throw Error(key + ' differs from the registered web app. Stopped before deployment.')
  }
  const path = '/admin/v2/projects/' + project
  const config = await get('identitytoolkit.googleapis.com', path + '/config', 'authorizedDomains')
  const host = project + '.web.app'
  if (!Array.isArray(config.authorizedDomains) || !config.authorizedDomains.includes(host))
    throw Error('The Hosting domain ' + host + ' is missing from Firebase Authentication.')
  const google = await get(
    'identitytoolkit.googleapis.com',
    path + '/defaultSupportedIdpConfigs/google.com',
    'enabled',
  )
  if (google.enabled !== true) throw Error('Google sign-in is disabled for this project.')
  const database = 'projects/' + project + '/databases/(default)'
  const db = await get(
    'firestore.googleapis.com',
    '/v1/' + database,
    'name,locationId,type,databaseEdition',
  )
  if (
    db.name !== database ||
    db.type !== 'FIRESTORE_NATIVE' ||
    db.databaseEdition !== 'STANDARD' ||
    !db.locationId
  )
    throw Error('Expected the default Standard edition Firestore database in Native mode.')
  return { values, origin: 'https://' + host, location: db.locationId }
}

// Compare bytes, including the assets required for an offline launch. A Hosting fallback
// can return HTTP 200 with the index page even when the requested script is missing.
export async function verifyBuild(origin, dir, fetchFile = globalThis.fetch) {
  const paths = [
    '',
    ...readdirSync(dir, { recursive: true, withFileTypes: true })
      .filter((f) => f.isFile())
      .map((f) => relative(dir, join(f.parentPath, f.name)).split(sep).join('/')),
  ]
  for (const required of ['index.html', 'manifest.webmanifest', 'sw.js']) {
    if (!paths.includes(required)) throw Error('Missing required build file ' + required)
  }
  for (const path of paths) {
    const url = origin + '/' + path
    const response = await fetchFile(url, {
      cache: 'no-store',
      redirect: 'error',
      signal: globalThis.AbortSignal.timeout(20000),
    })
    if (
      !response.ok ||
      !Buffer.from(await response.arrayBuffer()).equals(readFileSync(join(dir, path || 'index.html')))
    )
      throw Error('Hosted file differs from this build at ' + url)
  }
  return paths.length
}
