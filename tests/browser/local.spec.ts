import { test, expect } from '@playwright/test'
import { add, button, route } from './actions'
for (const width of [1440, 810, 390]) {
  test('production dashboard and responsive routes at ' + width, async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.setViewportSize({ width, height: 900 })
    await page.goto('/')
    await expect(page.getByRole('heading', { name: /Welcome back/ })).toBeVisible()
    const manifest = await page.evaluate(async () => await (await fetch('/manifest.webmanifest')).json())
    expect(manifest.display).toBe('standalone')
    expect(manifest.icons).toHaveLength(2)
    for (const hash of [
      'dashboard',
      'roadmap',
      'problems',
      'revisions',
      'planner',
      'journal',
      'contests',
      'lab',
      'vault',
      'settings',
    ]) {
      await route(page, hash)
      await expect(page.locator('nav [aria-current]')).toHaveAttribute('href', '#' + hash)
      expect(await page.evaluate(() => document.body.scrollWidth), hash).toBeLessThanOrEqual(width)
    }
    await button(page, 'Toggle theme').click()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'Light')
    expect(errors).toEqual([])
  })
}
test('offline app shell, record persistence, revision history and backup restore', async ({
  page,
  browser,
}) => {
  await page.goto('/#problems')
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true))
  await add(page, 'Array rotate')
  await page.context().setOffline(true)
  await page.reload()
  await expect(page.getByText('Array rotate', { exact: true })).toBeVisible()
  await add(page, 'Second offline')
  await route(page, 'revisions')
  await page.getByText('Array rotate', { exact: true }).click()
  await expect(page.locator('dialog pre')).toHaveCount(0)
  await page.getByLabel('Your reasoning').fill('reverse three ranges')
  await button(page, 'Compare & rate').click()
  await expect(page.locator('dialog pre')).toContainText('int first')
  await page.getByRole('button', { name: /Good ·/ }).click()
  await expect(page.locator('dialog')).toHaveCount(0)
  await route(page, 'settings')
  const file = page.waitForEvent('download')
  await button(page, 'Export JSON').click()
  const path = await (await file).path()
  const other = await browser.newPage()
  await other.goto('/#settings')
  await button(other, 'Import records').click()
  await other.getByLabel('Select file').setInputFiles(path)
  await button(other, 'Confirm import').click()
  await expect(other.locator('dialog')).toHaveCount(0)
  await route(other, 'problems')
  await other.getByText('Array rotate', { exact: true }).click()
  await expect(other.locator('dialog')).toContainText('revision Good')
  await button(other, 'Close').click()
  await expect(other.getByText('Second offline', { exact: true })).toBeVisible()
  await other.close()
})
test('roadmap progress, pattern explanation, journal, study session, contest and code library', async ({
  page,
}) => {
  await page.goto('/#roadmap')
  await page.getByText('Arrays', { exact: true }).click()
  await page.getByText('Traversal', { exact: true }).click()
  await button(page, 'Save progress').click()
  await expect(page.locator('dialog')).toHaveCount(0)
  await page.reload()
  await page.getByText('Arrays', { exact: true }).click()
  await expect(page.getByRole('checkbox', { name: 'Traversal' })).toBeChecked()
  await button(page, 'Close').click()
  await route(page, 'lab')
  await page.getByRole('combobox', { name: 'Algorithm' }).selectOption('Hashing')
  await expect(button(page, 'Check answer')).toBeDisabled()
  await page.getByLabel('Why does it work').fill('Constant expected lookup')
  await button(page, 'Check answer').click()
  await expect(button(page, 'Next challenge')).toBeVisible()
  await route(page, 'journal')
  await button(page, 'Log mistake').click()
  await page.getByLabel('Problem name').fill('Trace')
  await page.getByRole('combobox', { name: 'Category' }).selectOption('Integer overflow')
  await button(page, 'Save mistake').click()
  await expect(page.getByText(/Promote before/)).toBeVisible()
  await route(page, 'planner')
  await button(page, 'Log session').click()
  await page.getByLabel('Study session name').fill('Graph revision')
  await page.getByLabel('Minutes').fill('40')
  await button(page, 'Save study session').click()
  await expect(page.getByText('Graph revision')).toBeVisible()
  await route(page, 'contests')
  await button(page, 'Log contest').click()
  await page.getByLabel('Contest name').fill('Campus 10')
  await page.getByLabel('Problems solved').fill('3')
  await button(page, 'Save contest').click()
  await expect(page.getByText('Campus 10')).toBeVisible()
  await route(page, 'vault')
  await button(page, 'New note').click()
  await page.getByLabel('Note name').fill('Personal queue')
  await page.getByLabel('C++ template').fill('queue<int> q;')
  await button(page, 'Save note').click()
  await expect(page.getByText('Personal queue')).toBeVisible()
})

test('add another attempt, reject duplicates, recover deletion and import assessment CSV', async ({
  page,
}) => {
  page.on('dialog', (d) => d.accept())
  await page.goto('/#problems')
  await add(page, 'Test record')
  await page.getByText('Test record', { exact: true }).click()
  await button(page, 'New attempt').click()
  await page.getByLabel('Time taken').fill('13')
  await page.getByLabel('Outcome').selectOption('Solved independently')
  await page.getByLabel('Hints used').fill('1')
  await page.getByLabel('C++ solution').fill('int second = 2;')
  await button(page, 'Save attempt').click()
  await expect(page.locator('.problemLine').getByText('Solved with help', { exact: true })).toBeVisible()
  await button(page, 'Log problem').first().click()
  await page.getByLabel('Problem name').fill('Test-record')
  await button(page, 'Save problem').click()
  await expect(page.getByRole('alert')).toContainText('Already recorded')
  await button(page, 'Cancel').click()
  await page.getByText('Test record', { exact: true }).click()
  await page.getByText('Compare solutions').click()
  await expect(page.locator('details pre')).toHaveCount(2)
  await button(page, 'Edit').click()
  await button(page, 'Delete').click()
  await button(page, 'Confirm deletion').click()
  await expect(page.getByText('Test record', { exact: true })).toHaveCount(0)
  await route(page, 'settings')
  await page.getByText('Test record · Deleted', { exact: true }).click()
  await page.locator('dialog summary').nth(1).click()
  await page.locator('dialog details[open]').getByRole('button', { name: 'Select version' }).click()
  await button(page, 'Restore version').click()
  await expect(page.locator('dialog')).toHaveCount(0)
  await route(page, 'problems')
  await expect(page.getByText('Test record', { exact: true })).toBeVisible()
  await route(page, 'contests')
  await button(page, 'Import CSV').click()
  await page.getByLabel('Select file').setInputFiles({
    name: 'results.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('Contest Name,Date,Problems Solved,Rank\nCollege Round,2025-01-02,4,17'),
  })
  await button(page, 'Confirm import').click()
  await page.getByText('College Round', { exact: true }).click()
  await expect(page.locator('dialog')).toContainText('17')
})
test('timer survives refresh and palette finds the saved session', async ({ page }) => {
  await page.goto('/')
  await button(page, 'Focus timer').click()
  await button(page, 'Start focus').click()
  await expect(button(page, 'Finish & save')).toBeVisible()
  await page.reload()
  await button(page, 'Focus timer').click()
  await button(page, 'Finish & save').click()
  await expect(page.locator('dialog')).toHaveCount(0)
  await page.keyboard.press('Control+k')
  await page.getByPlaceholder('Find a record, topic or page').fill('Deep work')
  await expect(page.locator('dialog')).toContainText('Deep work')
})
