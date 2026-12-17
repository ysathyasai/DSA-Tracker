import { defineConfig } from '@playwright/test'
import { existsSync } from 'node:fs'

export default defineConfig({
  testDir: '.',
  globalSetup: './extract.ts',
  testMatch: 'app.spec.ts',
  outputDir: '../../test-results/android',
  reporter: [['list'], ['json', { outputFile: '../../android/build/tests.json' }]],
  workers: 2,
  fullyParallel: true,
  timeout: 50000,
  use: {
    launchOptions: { executablePath: existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined },
    isMobile: true,
    hasTouch: true,
    actionTimeout: 7000,
    screenshot: 'only-on-failure',
  },
})
