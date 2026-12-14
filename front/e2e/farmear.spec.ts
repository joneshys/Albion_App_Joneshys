import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { openAll } from './open'

test('farmear, vender y deshacer, sin desbordes', async ({ page }) => {
  await page.route('**/capturas/index.json', (r) => r.fulfill({ status: 404, json: {} }))
  await page.route('**/render.albiononline.com/**', (r) => r.abort())
  await page.route('**/*.albion-online-data.com/**', (r) => {
    const ids = decodeURIComponent(new URL(r.request().url()).pathname.split('/').pop()!.replace('.json', '')).split(',')
    const date = new Date().toISOString().slice(0, 19)
    return r.fulfill({
      headers: { 'access-control-allow-origin': '*' },
      json: ids.map((item_id) => ({ item_id, city: 'Lymhurst', buy_price_max: 100, buy_price_max_date: date, sell_price_min: 0, sell_price_min_date: date })),
    })
  })
  await page.goto('/#inventario')
  await page.getByTestId('add-qty').fill('50')
  await page.getByRole('button', { name: 'Añadir', exact: true }).click()
  await page.getByRole('button', { name: 'Farmear' }).click()
  const wood = page.locator('[data-farm="T4_WOOD"]')
  await wood.locator('> summary').click()
  await expect(wood).toContainText('Azul')
  await expect(wood).toContainText('mapas')
  const check = async () => {
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
    expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => `${v.id}: ${v.nodes[0].target}`)).toEqual([])
  }
  await check()
  await page.getByRole('button', { name: 'Qué hacer' }).click()
  await openAll(page)
  await check()
  await page.locator('.done').first().click()
  await expect(page.getByTestId('undo')).toBeVisible()
  await page.getByTestId('undo').click()
  await page.getByRole('button', { name: 'Mis recursos' }).click()
  await expect(page.locator('.stock li')).toHaveCount(1)
})
