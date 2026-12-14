import { defineConfig } from '@playwright/test'
import { existsSync } from 'node:fs'
const emulated = !!process.env.FORGE_EMULATOR
const port = emulated ? 4174 : 4173
const baseURL = 'http://127.0.0.1:' + port
export default defineConfig({
  testDir: 'tests/browser',
  testMatch: emulated ? 'cloud.spec.ts' : 'local.spec.ts',
  timeout: 90000,
  expect: { timeout: 12000 },
  use: {
    actionTimeout: 9000,
    baseURL,
    launchOptions: { executablePath: existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined },
    trace: 'retain-on-failure',
  },
  webServer: {
    command:
      'npm run preview -- --host 127.0.0.1 --strictPort --port ' +
      port +
      (emulated ? ' --outDir dist-emulator' : ''),
    url: baseURL,
    reuseExistingServer: true,
  },
})
