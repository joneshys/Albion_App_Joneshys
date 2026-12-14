import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

const CITIES = ['Bridgewatch', 'Caerleon', 'Fort Sterling', 'Lymhurst', 'Martlock']
const PIXEL = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')

/** En móvil los filtros arrancan plegados. */
async function openFilters(page: Page) {
  const title = page.locator('.fold-title')
  if (await title.isVisible()) await title.click()
}

async function mock(page: Page) {
  await page.route('**/render.albiononline.com/**', (r) => r.fulfill({ body: PIXEL, contentType: 'image/png' }))
  await page.route('**/*.albion-online-data.com/**', (r) => {
    const ids = decodeURIComponent(new URL(r.request().url()).pathname.split('/').pop()!.replace('.json', '')).split(',')
    const date = new Date().toISOString().slice(0, 19)
    return r.fulfill({
      json: ids.flatMap((item_id) => CITIES.map((city, i) => ({
        item_id, city, sell_price_min: 100 + i * 10, sell_price_min_date: date,
        buy_price_max: 50 + i * 10, buy_price_max_date: date,
      }))),
      headers: { 'access-control-allow-origin': '*' },
    })
  })
}

test.beforeEach(async ({ page }) => {
  await mock(page)
  await page.goto('/#recursos')
  await openFilters(page)
})

test('Builds queda oculto en Recursos', async ({ page }) => {
  await expect(page.getByText('Mis builds')).toBeHidden()
})

test('compara precios al comprar y al vender', async ({ page }) => {
  await page.getByRole('button', { name: 'Comprar' }).click()
  const t4 = page.locator('[data-tier="4"] [data-best]')
  await expect(t4).toHaveText(/100\s*Bridgewatch/)
  await page.getByRole('button', { name: 'Vender' }).click()
  await expect(t4).toHaveText(/90\s*Martlock/)
  await page.getByText('Ciudades (7 de 7)').click()
  await page.getByRole('button', { name: 'Martlock', exact: true }).click()
  await expect(t4).toHaveText(/80\s*Lymhurst/)
})

test('filtra por recurso, estado y encantamiento', async ({ page }) => {
  await page.getByRole('button', { name: 'Piedra' }).click()
  await page.getByRole('button', { name: '.3' }).click()
  await expect(page.locator('.resources h2')).toHaveText('Piedra .3')
  await expect(page.locator('.matrix tbody tr')).toHaveCount(5)
  await expect(page.getByRole('button', { name: '.4' })).toBeDisabled()
  await page.getByRole('button', { name: 'Refinado' }).click()
  await expect(page.locator('.resources h2')).toHaveText('Bloques de piedra')
  await expect(page.locator('.matrix tbody tr')).toHaveCount(7)
})

test('las ciudades conservan su columna al cambiar de recurso', async ({ page }) => {
  const order = () => page.locator('[data-tier="4"] td[data-city]').evaluateAll((tds) => tds.map((td) => td.getAttribute('data-city')))
  await expect.poll(async () => (await order()).length).toBe(7)
  const before = await order()
  await page.getByRole('button', { name: 'Vender' }).click()
  await page.getByRole('button', { name: 'Mineral' }).click()
  expect(await order()).toEqual(before)
})

test('explica el límite del servicio de precios', async ({ page }) => {
  await page.route('**/*.albion-online-data.com/**', (r) => r.fulfill({ status: 429, headers: { 'access-control-allow-origin': '*' } }))
  await page.getByRole('button', { name: 'Fibra' }).click()
  await expect(page.getByRole('alert')).toContainText('pide esperar')
})

test('sin desbordes ni fallos de accesibilidad, y navega a Builds', async ({ page }) => {
  await expect(page.locator('[data-tier="8"] td[data-city]').first()).toBeVisible()
  const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
  expect(await overflow()).toBeLessThanOrEqual(0)
  expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => `${v.id}: ${v.nodes[0].target}`)).toEqual([])
  await page.getByRole('link', { name: 'Builds' }).click()
  await expect(page.getByRole('heading', { name: 'Editor' })).toBeVisible()
  expect(await overflow()).toBeLessThanOrEqual(0)
})
