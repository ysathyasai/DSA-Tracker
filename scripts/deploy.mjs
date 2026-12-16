import process from 'node:process'
import console from 'node:console'
import http from 'node:http'
import { spawnSync } from 'node:child_process'
import { loadEnv } from 'vite'
import firebase from 'firebase-tools'
import { Client } from 'firebase-tools/lib/apiv2.js'
import { checkRelease, chooseProject, verifyBuild, verifySpark } from './spark.mjs'

const cli = 'node_modules/firebase-tools/lib/bin/firebase.js'
const configured = loadEnv('production', process.cwd(), 'VITE_FIREBASE_')
const projectId = configured.VITE_FIREBASE_PROJECT_ID

// Use the signed-in Firebase CLI session for these read-only calls. Avoid logging the
// returned app settings or provider configuration, even when CLI diagnostics are enabled.
function reader(project) {
  return async (host, path, fields) => {
    try {
      const result = await new Client({ urlPrefix: 'https://' + host }).get(path, {
        headers: { 'x-goog-user-project': project },
        queryParams: { fields },
        timeout: 20000,
        skipLog: { resBody: true },
      })
      return result.body
    } catch (e) {
      throw Error('Could not verify ' + host + path + ' (status ' + (e.status || 'unavailable') + ').')
    }
  }
}

function run(args, env = process.env) {
  const result = spawnSync(process.execPath, args, { stdio: 'inherit', env })
  if (result.error) throw result.error
  if (result.status !== 0) throw Error('Release command failed. Check its output above.')
}

async function release() {
  const args = process.argv.slice(2)
  if (args.length > 1 || (args.length === 1 && args[0] !== '--check'))
    throw Error('Unknown release option.')
  const checkOnly = args[0] === '--check'
  if (!projectId && !checkOnly)
    throw Error(
      'A deployment requires VITE_FIREBASE_PROJECT_ID. Run npm run deploy:check for read-only discovery.',
    )
  const projects = projectId ? [] : await firebase.projects.list({ nonInteractive: true })
  const project = chooseProject(projectId, projects)
  const apps = await firebase.apps.list('WEB', { project, nonInteractive: true })
  const get = reader(project)
  const { values, origin, location } = await checkRelease(project, configured, apps, get)
  console.log(
    'Verified no billing account, web app, Google provider and Firestore configuration for ' +
      project +
      ' in ' +
      location +
      '.',
  )
  if (checkOnly) return

  run([process.env.npm_execpath, 'run', 'build'], { ...process.env, ...values })
  await verifySpark(project, get)
  run([
    cli,
    'deploy',
    '--only',
    'firestore:rules,firestore:indexes,hosting',
    '--project',
    project,
    '--non-interactive',
  ])
  http.setGlobalProxyFromEnv?.()
  const count = await verifyBuild(origin, 'dist')
  console.log(
    'Verified ' +
      count +
      ' public paths on ' +
      origin +
      '. Live sign-in and synchronization still need a browser test.',
  )
}

release().catch((error) => {
  console.error('Release stopped. ' + error.message)
  process.exitCode = 1
})
