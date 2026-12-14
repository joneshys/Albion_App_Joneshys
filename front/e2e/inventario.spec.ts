import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { openAll } from './open'

const PIXEL = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')

test.beforeEach(async ({ page }) => {
  // Las capturas reales del jugador no deben colarse en las pruebas.
  await page.route('**/capturas/index.json', (r) => r.fulfill({ status: 404, json: {} }))
  await page.route('**/render.albiononline.com/**', (r) => r.fulfill({ body: PIXEL, contentType: 'image/png' }))
  await page.route('**/*.albion-online-data.com/**', (r) => {
    const ids = decodeURIComponent(new URL(r.request().url()).pathname.split('/').pop()!.replace('.json', '')).split(',')
    const date = new Date().toISOString().slice(0, 19)
    return r.fulfill({
      headers: { 'access-control-allow-origin': '*' },
      json: ids.flatMap((item_id) => ['Martlock', 'Lymhurst'].map((city, i) => ({
        item_id, city, buy_price_max: 100 + i * 10, buy_price_max_date: date,
        sell_price_min: 200, sell_price_min_date: date,
      }))),
    })
  })
  await page.goto('/#inventario')
})

test('importa el inventario, calcula y lo conserva al recargar', async ({ page }) => {
  await page.locator('.inventory input[type="file"]').setInputFiles({
    name: 'inventario.json', mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify([{ id: 'T4_WOOD', cantidad: 10 }, { id: 'T4_HIDE_LEVEL2@2', cantidad: 5 }])),
  })
  await expect(page.getByTestId('strategy')).toContainText('Tu mejor jugada')
  await page.getByRole('button', { name: 'Vender', exact: true }).click()
  await expect(page.getByTestId('plan')).toContainText('Lleva todo a')
  await page.reload()
  await page.getByRole('button', { name: 'Mis recursos' }).click()
  await expect(page.locator('.stock li')).toHaveCount(2)
  await openAll(page)
  await page.getByLabel('Cantidad de Madera T4').fill('20')
  await page.getByLabel('Cantidad de Madera T4').blur()
  await expect(page.locator('[data-line="T4_WOOD"] .total')).toHaveText(/2[.]?200/)
})

test('sin desbordes ni fallos de accesibilidad', async ({ page }) => {
  await page.getByTestId('add-qty').fill('999')
  await page.getByRole('button', { name: 'Añadir', exact: true }).click()
  await page.getByRole('button', { name: 'Vender', exact: true }).click()
  await expect(page.getByTestId('plan')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => `${v.id}: ${v.nodes[0].target}`)).toEqual([])
})

test('propone un viaje, permite cambiar la forma de venta, repartir y elegir ciudad', async ({ page }) => {
  await page.getByTestId('add-qty').fill('100')
  await page.getByRole('button', { name: 'Añadir', exact: true }).click()
  await page.getByRole('button', { name: 'Vender', exact: true }).click()
  const plan = page.getByTestId('plan')
  await expect(plan).toContainText('Lleva todo a')
  await openAll(page)
  await expect(plan).toContainText('Publica orden')
  await expect(page.getByTestId('cash')).toHaveText('0')

  await page.getByTestId('premium').fill('500')
  await expect(plan).toContainText('Vende ya')
  await expect(page.getByTestId('cash')).toHaveText(/10[.]?120/)

  await page.getByRole('button', { name: 'Repartir' }).click()
  await openAll(page)
  await expect(plan).toContainText('Recorre 1 ciudad')
  await page.locator('.compare button', { hasText: 'Martlock' }).click()
  await expect(plan.locator('h3')).toContainText('Martlock')

  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => `${v.id}: ${v.nodes[0].target}`)).toEqual([])
})

test('separa la venta segura de la no segura', async ({ page }) => {
  await page.route('**/api/v2/stats/prices/**', (r) => {
    const date = new Date().toISOString().slice(0, 19)
    return r.fulfill({
      headers: { 'access-control-allow-origin': '*' },
      json: [['Lymhurst', 100], ['Caerleon', 300]].map(([city, price]) => ({
        item_id: 'T4_WOOD', city, buy_price_max: price, buy_price_max_date: date, sell_price_min: 0, sell_price_min_date: date,
      })),
    })
  })
  await page.getByTestId('add-qty').fill('10')
  await page.getByRole('button', { name: 'Añadir', exact: true }).click()
  await page.getByRole('button', { name: 'Vender', exact: true }).click()
  await expect(page.getByTestId('side-safe')).toContainText('Lymhurst')
  await expect(page.getByTestId('side-risky')).toContainText('Caerleon')
  await expect(page.getByTestId('plan')).toContainText('Lymhurst')
  await page.getByTestId('side-risky').click()
  await expect(page.getByTestId('plan').locator('h3')).toContainText('Caerleon')
  await page.getByTestId('from').selectOption('Thetford')
  await openAll(page)
  await expect(page.locator('.plan .routes li.rojo').first()).toBeVisible()
  expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => v.id)).toEqual([])
})

test('carga el inventario de las capturas', async ({ page }) => {
  await page.route('**/inventario.json', (r) => r.fulfill({ json: [{ id: 'T4_WOOD', cantidad: 504 }] }))
  await page.getByTestId('captures').click()
  await expect(page.getByTestId('side-safe')).toContainText('1 de 1')
})

test('separa por sitio y avisa cuando hay que juntar la carga', async ({ page }) => {
  await page.locator('.inventory input[type="file"]').setInputFiles({
    name: 'inventario.json', mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify([{ id: 'T4_WOOD', cantidad: 10, lugar: 'Lymhurst' }, { id: 'T4_HIDE', cantidad: 5 }])),
  })
  await expect(page.getByTestId('pickup')).toContainText('2 sitios')
  await page.locator('[data-place="Lymhurst"]').click()
  await expect(page.getByTestId('pickup')).toBeHidden()
  await page.locator('[data-place=""]').click()
  await page.getByRole('button', { name: 'Mis recursos' }).click()
  await expect(page.locator('.stock li')).toHaveCount(1)
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
})
