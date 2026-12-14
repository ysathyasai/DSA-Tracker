import { expect, type Page } from '@playwright/test'
export const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
export async function route(page: Page, hash: string) {
  await page.evaluate((name) => {
    location.hash = name
  }, hash)
}
export async function add(p: Page, title: string) {
  await button(p, 'Log problem').first().click()
  const dialog = p.getByRole('dialog')
  await dialog.getByLabel('Problem name').fill(title)
  await dialog.getByRole('combobox', { name: 'Topic' }).selectOption('Arrays')
  await dialog.getByLabel('Outcome').selectOption('Solved independently')
  await dialog.getByLabel('Time taken').fill('26')
  await dialog.getByLabel('C++ solution').fill('int first = 1;')
  await dialog.getByLabel('Next revision').fill('2025-01-01')
  await button(p, 'Save problem').click()
  await expect(dialog).toBeHidden()
}
export async function edit(p: Page, title: string, tags: string) {
  await p.getByText(title, { exact: true }).first().click()
  await button(p, 'Edit').click()
  await p.getByLabel('Tags (comma separated)').fill(tags)
  await button(p, 'Save problem').click()
  await expect(p.getByRole('dialog')).toBeHidden()
}
