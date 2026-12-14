import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

const PIXEL = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')

// Usa el catálogo real generado por `npm run catalog`.
test.beforeEach(async ({ page }) => {
  await page.route('**/render.albiononline.com/**', (r) => r.fulfill({ body: PIXEL, contentType: 'image/png' }))
  await page.goto('/#builds')
  await expect(page.getByText('Cargando catálogo')).toBeHidden()
})

test('elige por tipo, cambia el nivel, guarda y busca', async ({ page }) => {
  await page.locator('[data-slot="main"]').click()
  const picker = page.getByRole('dialog')
  await expect(picker).toBeInViewport()
  await picker.getByTestId('category').selectOption({ label: 'Arco' })
  await expect(picker.locator('.result').first()).toContainText('T4 · Arco')
  const names = await picker.locator('.result span').allTextContents()
  expect(new Set(names).size).toBe(names.length)
  await picker.locator('.result').first().click()
  await expect(picker).toBeHidden()
  await expect(page.locator('[data-slot="off"]')).toBeDisabled()

  await page.getByLabel('Nivel de Arma').selectOption({ label: 'T6' })
  await page.getByLabel('Encantamiento de Arma').selectOption({ label: '.2' })
  await page.getByLabel('Nombre', { exact: true }).fill('Arquero')
  await page.getByRole('button', { name: 'Guardar build' }).click()
  await page.reload()
  await page.getByTestId('build-search').fill('arco')
  await page.getByRole('button', { name: /^Arquero/ }).click()
  await expect(page.getByLabel('Nivel de Arma')).toHaveValue(/^T6_/)
  await expect(page.getByLabel('Encantamiento de Arma')).toHaveValue('2')
})

test('la comida se ve entera y Escape cierra', async ({ page }) => {
  await page.locator('[data-slot="food"]').click()
  await expect(page.getByRole('dialog').locator('.result').first()).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toBeHidden()
})

test('sin desbordes ni fallos de accesibilidad', async ({ page }) => {
  await page.locator('[data-slot="head"]').click()
  await expect(page.getByRole('dialog').locator('.result').first()).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => `${v.id}: ${v.nodes[0].target}`)).toEqual([])
})
