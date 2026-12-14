import process from 'node:process'
import console from 'node:console'
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { loadEnv } from 'vite'

const values = loadEnv('production', process.cwd(), 'VITE_FIREBASE_')
const project = values.VITE_FIREBASE_PROJECT_ID
const missing = ['PROJECT_ID', 'APP_ID', 'API_KEY', 'AUTH_DOMAIN'].filter(
  (name) => !values['VITE_FIREBASE_' + name],
)
if (missing.length)
  throw Error(
    'Add the web configuration for a Firebase Spark project to .env.local. Missing ' +
      missing.join(', '),
  )
if (!/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(project) || project.startsWith('demo-'))
  throw Error('Provide a valid Firebase project ID')
function run(bin, args) {
  const result = spawnSync(bin, args, { stdio: 'inherit' })
  if (result.error) throw result.error
  if (result.status !== 0) process.exit(result.status ?? 1)
}
const cli = 'node_modules/firebase-tools/lib/bin/firebase.js'
run(process.execPath, [cli, 'apps:list', 'WEB', '--project', project, '--non-interactive'])
run(process.execPath, [process.env.npm_execpath, 'run', 'build'])
run(process.execPath, [
  cli,
  'deploy',
  '--only',
  'firestore:rules,firestore:indexes,hosting',
  '--project',
  project,
  '--non-interactive',
])
const origin = 'https://' + project + '.web.app'
for (const path of ['/index.html', '/manifest.webmanifest', '/sw.js']) {
  const response = await globalThis.fetch(origin + path, { cache: 'no-store' })
  if (!response.ok || (await response.text()) !== readFileSync('dist' + path, 'utf8'))
    throw Error('Could not verify ' + origin + path)
}
console.log('Verified production files on ' + origin)
