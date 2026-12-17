import { test, expect, type Page } from '@playwright/test'
import { add, button, route } from '../browser/actions'

const origin = 'https://appassets.androidplatform.net'
const screens = [
  [320, 568],
  [360, 640],
  [360, 800],
  [375, 812],
  [390, 844],
  [412, 915],
  [432, 936],
  [800, 360],
  [768, 1024],
  [1280, 800],
]
const policy =
  "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; form-action 'none'"

async function verifyWidth(page: Page) {
  expect(await page.evaluate(() => document.body.scrollWidth)).toBeLessThanOrEqual(
    page.viewportSize()!.width,
  )
  expect(
    await page
      .locator('dialog[open]')
      .evaluateAll((elements) => elements.every((d) => d.scrollWidth <= d.clientWidth)),
  ).toBe(true)
}

for (const [width, height] of screens) {
  test.describe(width + 'x' + height, () => {
    test.use({ viewport: { width, height } })
    const errors = new WeakMap<Page, string[]>()
    test.beforeEach(async ({ page }) => {
      const issues: string[] = []
      errors.set(page, issues)
      page.on('pageerror', (e) => issues.push(e.message))
      page.on('console', (m) => {
        if (m.type() === 'error') issues.push(m.text())
      })
      await page.route('**/*', async (handler) => {
        const url = new URL(handler.request().url())
        if (url.origin !== origin) {
          issues.push('Unexpected network request ' + url)
          return handler.abort()
        }
        const file = url.pathname === '/' ? '/index.html' : url.pathname
        await handler.fulfill({
          path: 'android/build/unpacked/assets/www' + file,
          headers: { 'Content-Security-Policy': policy },
        })
      })
      await page.context().setOffline(true)
      await page.goto(origin + '/')
      await expect(page.getByRole('heading', { name: /Welcome back/ })).toBeVisible()
      await page.evaluate(() => document.fonts.ready)
      await verifyWidth(page)
    })
    test.afterEach(async ({ page }) => {
      expect(errors.get(page)).toEqual([])
    })
    test('all routes, theme, drawer and Android back', async ({ page }) => {
      const back = () => page.evaluate(() => window.forgeBack?.())
      if (width <= 1000) {
        await button(page, 'Open menu').tap()
        await expect(page.locator('.drawer')).toHaveCount(1)
        expect(await back()).toBe(true)
        await expect(page.locator('.drawer')).toHaveCount(0)
        if (height > 460) {
          await page.locator('.quickTabs [href="#problems"]').tap()
          await expect(page.locator('.quickTabs [aria-current]')).toHaveAttribute('href', '#problems')
        }
      }
      for (const hash of [
        'dashboard',
        'problems',
        'revisions',
        'planner',
        'roadmap',
        'lab',
        'mocks',
        'contests',
        'vault',
        'journal',
        'settings',
      ]) {
        await route(page, hash)
        await expect(page.locator('.sidebar [aria-current]')).toHaveAttribute('href', '#' + hash)
        await verifyWidth(page)
      }
      await expect(page.getByText('Sign in with Google')).toHaveCount(0)
      await button(page, 'Search').tap()
      await expect(page.locator('dialog')).toBeVisible()
      expect(await back()).toBe(true)
      await expect(page.locator('dialog')).toHaveCount(0)
      expect(await back()).toBe(false)
      await route(page, 'dashboard')
      const slider = page.getByRole('slider', { name: 'Study time by day' })
      await expect(slider).toHaveValue('6')
      await page.getByLabel('Comparison period').selectOption('30')
      await expect(slider).toHaveValue('29')
      await slider.press('ArrowLeft')
      await expect(slider).toHaveValue('28')
      await button(page, 'Toggle theme').tap()
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'Light')
      await page.reload()
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'Light')
    })

    test('problem, offline restart, recall and calendar export', async ({ page }) => {
      await route(page, 'problems')
      await add(page, 'Array rotate')
      await page.reload()
      await expect(page.getByText('Array rotate', { exact: true })).toBeVisible()
      await verifyWidth(page)
      await route(page, 'revisions')
      await page.evaluate(() => {
        window.ForgeAndroid = {
          save: (content, ext) => {
            localStorage.setItem(ext, content)
            window.forgeSaved?.(true)
          },
        }
      })
      await button(page, 'Export calendar').tap()
      await button(page, 'Download .ics').tap()
      expect(await page.evaluate(() => localStorage.getItem('ics'))).toContain('BEGIN:VCALENDAR')
      await page.getByText('Array rotate', { exact: true }).tap()
      await expect(page.locator('dialog pre')).toHaveCount(0)
      await page.getByLabel('Your reasoning').fill('Reverse three ranges')
      await button(page, 'Compare & rate').tap()
      await expect(page.locator('dialog pre')).toContainText('int first')
      await verifyWidth(page)
      await page.getByRole('button', { name: /Good ·/ }).tap()
      await expect(page.locator('dialog')).toHaveCount(0)
    })

    test('backup, cancellation, CSV import and restart', async ({ page }) => {
      await route(page, 'problems')
      await add(page, 'Saved locally')
      await route(page, 'settings')
      await page.evaluate(() => {
        window.ForgeAndroid = {
          save: (content, ext) => {
            localStorage.setItem(ext, content)
            window.forgeSaved?.(localStorage.getItem('cancel') !== 'true')
          },
        }
      })
      await button(page, 'Export JSON').tap()
      await expect(page.getByText(/All saved versions included/)).toBeVisible()
      const json = await page.evaluate(() => localStorage.getItem('json'))
      expect(JSON.parse(json!).changes[0].value.title).toBe('Saved locally')
      await button(page, 'Export CSV').tap()
      expect(await page.evaluate(() => localStorage.getItem('csv'))).toContain('Saved locally')
      await button(page, 'Import records').tap()
      await page.getByLabel('Select file').setInputFiles({
        name: 'rows.csv',
        mimeType: 'text/csv',
        buffer: Buffer.from('title,topic\nOther device,Arrays\n'),
      })
      await verifyWidth(page)
      await page.evaluate(() => localStorage.setItem('cancel', 'true'))
      await button(page, 'Confirm import').tap()
      await expect(button(page, 'Confirm import')).toBeEnabled()
      await expect(page.locator('dialog')).toHaveCount(1)
      await page.evaluate(() => localStorage.removeItem('cancel'))
      await button(page, 'Confirm import').tap()
      await expect(page.locator('dialog')).toHaveCount(0)
      await page.reload()
      await route(page, 'problems')
      await expect(page.getByText('Saved locally', { exact: true })).toBeVisible()
      await expect(page.getByText('Other device', { exact: true })).toBeVisible()
      await route(page, 'settings')
      await expect(page.getByText(/1 change since backup/)).toBeVisible()
    })

    test('mock round autosave, rotation and C++ recovery', async ({ page }) => {
      await route(page, 'mocks')
      await page.getByRole('combobox', { name: 'Problem' }).selectOption('climb')
      await button(page, 'Start round').tap()
      await page.getByLabel('Restate').fill('Remember the minimum')
      await page.getByLabel('Prediction 1').fill('7')
      await page.getByLabel('C++ draft').fill('int low = 8;')
      await expect(page.getByText('Draft saved on this device')).toBeVisible()
      await page.setViewportSize({ width: height, height: width })
      await verifyWidth(page)
      await page.reload()
      await expect(page.getByLabel('Restate')).toHaveValue('Remember the minimum')
      await expect(page.getByLabel('C++ draft')).toHaveValue('int low = 8;')
      await expect(page.getByLabel('Prediction 1')).toHaveValue('7')
    })

    test('roadmap, journal, timer and vault persistence', async ({ page }) => {
      await route(page, 'roadmap')
      await page.getByText('Arrays', { exact: true }).tap()
      await page.getByText('Traversal', { exact: true }).tap()
      await button(page, 'Save progress').tap()
      await expect(page.locator('dialog')).toHaveCount(0)
      await page.reload()
      await page.getByText('Arrays', { exact: true }).tap()
      await expect(page.getByRole('checkbox', { name: 'Traversal' })).toBeChecked()
      await button(page, 'Close').tap()
      await route(page, 'journal')
      await button(page, 'Log mistake').tap()
      await page.getByLabel('Problem name').fill('Trace')
      await page.getByRole('combobox', { name: 'Category' }).selectOption('Integer overflow')
      await button(page, 'Save mistake').tap()
      await expect(page.getByText(/Promote before/)).toBeVisible()
      await route(page, 'vault')
      await button(page, 'New note').tap()
      await page.getByLabel('Note name').fill('Queue review')
      await page.getByLabel('C++ template').fill('queue<int> q;')
      await button(page, 'Save note').tap()
      await expect(page.getByText('Queue review')).toBeVisible()
      await route(page, 'contests')
      for (const solved of ['3', '5']) {
        await button(page, 'Log contest').tap()
        await page.getByLabel('Contest name').fill('Practice ' + solved)
        await page.getByLabel('Problems solved').fill(solved)
        await button(page, 'Save contest').tap()
        await expect(page.locator('dialog')).toHaveCount(0)
      }
      await expect(page.getByRole('slider', { name: 'Problems solved by contest' })).toBeVisible()
      await expect(page.getByText('Peak · 5 solved')).toBeVisible()
      await route(page, 'dashboard')
      await button(page, 'Focus timer').tap()
      await page.getByLabel('Session name').fill('Practice on the train')
      await button(page, 'Start focus').tap()
      await expect(button(page, 'Finish & save')).toBeVisible()
      await page.reload()
      await button(page, 'Focus timer').tap()
      await expect(button(page, 'Finish & save')).toBeVisible()
      await expect(page.getByLabel('Session name')).toHaveValue('Practice on the train')
      await verifyWidth(page)
    })
  })
}
