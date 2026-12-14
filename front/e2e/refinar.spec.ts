import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

const PIXEL = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')

// Usa las recetas reales generadas por `npm run catalog`.
test.beforeEach(async ({ page }) => {
  await page.route('**/render.albiononline.com/**', (r) => r.fulfill({ body: PIXEL, contentType: 'image/png' }))
  await page.route('**/*.albion-online-data.com/**', (r) => {
    const ids = decodeURIComponent(new URL(r.request().url()).pathname.split('/').pop()!.replace('.json', '')).split(',')
    const date = new Date().toISOString().slice(0, 19)
    return r.fulfill({
      headers: { 'access-control-allow-origin': '*' },
      json: ids.map((item_id) => {
        const price = item_id === 'T4_PLANKS' ? 500 : item_id === 'T4_WOOD' ? 100 : 50
        return { item_id, city: 'Martlock', buy_price_max: price, buy_price_max_date: date, sell_price_min: price, sell_price_min_date: date }
      }),
    })
  })
  await page.addInitScript(() => localStorage.setItem('forja.inventory', JSON.stringify([{ id: 'T4_WOOD', cantidad: 100 }])))
  await page.goto('/#refinar')
})

test('dice si conviene refinar y recalcula la devolución', async ({ page }) => {
  await page.getByText('Ajustes:').click()
  await page.getByTestId('return').fill('0')
  await expect(page.getByTestId('gain')).toHaveText(/11[.]?300/)
  await expect(page.locator('.plans li')).toContainText('Refina')
})

test('sin desbordes ni fallos de accesibilidad', async ({ page }) => {
  await expect(page.getByTestId('gain')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => `${v.id}: ${v.nodes[0].target}`)).toEqual([])
})
