import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

/** En móvil los filtros arrancan plegados. */
async function openFilters(page: Page) {
  const title = page.locator('.fold-title')
  if (await title.isVisible()) await title.click()
}


const PIXEL = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')

test.beforeEach(async ({ page }) => {
  await page.route('**/render.albiononline.com/**', (r) => r.fulfill({ body: PIXEL, contentType: 'image/png' }))
  await page.route('**/*.albion-online-data.com/**', (r) => {
    const ids = decodeURIComponent(new URL(r.request().url()).pathname.split('/').pop()!.replace('.json', '')).split(',')
    const date = new Date().toISOString().slice(0, 19)
    return r.fulfill({
      headers: { 'access-control-allow-origin': '*' },
      json: ids.flatMap((item_id, n) => ['Martlock', 'Lymhurst'].map((city, i) => ({
        item_id, city, sell_price_min: 100 + i * 100, sell_price_min_date: date,
        buy_price_max: 90 + i * 60 + n, buy_price_max_date: date,
      }))),
    })
  })
  await page.goto('/')
  await openFilters(page)
  // En móvil los grupos de viajes llegan plegados.
  await page.locator('.zone-group[data-zone="blue"]').evaluate((d) => ((d as HTMLDetailsElement).open = true))
})

test('muestra quién paga más, las oportunidades y abre el detalle', async ({ page }) => {
  await expect(page.locator('.sale')).toHaveCount(5)
  await expect(page.locator('.deals > li')).toHaveCount(3)
  await page.getByRole('button', { name: 'Ver 5 más' }).click()
  await expect(page.locator('.deals > li')).toHaveCount(8)
  await expect(page.locator('.deals > li').first()).toContainText(/Compra en\s*Martlock/)
  await expect(page.locator('.deals > li').first()).toContainText(/Vende en\s*Lymhurst/)
  const top = page.locator('.sale').first()
  const resource = await top.locator('.title').textContent()
  await top.click()
  await expect(page.locator('.resources h2')).toHaveText(resource!)
})

test('sin desbordes ni fallos de accesibilidad', async ({ page }) => {
  await expect(page.locator('.deals > li').first()).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => `${v.id}: ${v.nodes[0].target}`)).toEqual([])
})

test('cambia el nivel de las tarjetas', async ({ page }) => {
  await page.getByTestId('tier').selectOption({ label: 'T6' })
  await expect(page.locator('#sales + p')).toContainText('unidad de T6')
  await expect(page.locator('.sale strong').first()).toBeVisible()
})

test('la opción seleccionada se ve con su fondo', async ({ page }) => {
  for (const name of ['Crudo', '.0', 'Más ganancia'])
    await expect(page.getByRole('button', { name, exact: true })).not.toHaveCSS('background-color', 'rgb(13, 15, 19)')
})

test('el orden por % es descendente y los viajes responden a tu plata', async ({ page }) => {
  const percents = async () =>
    (await page.locator('.deals .ret').allTextContents()).map((t) => Number(t.match(/\d+/)![0]))
  await page.getByRole('button', { name: 'Mejor %' }).click()
  const list = await percents()
  expect(list).toEqual([...list].sort((a, b) => b - a))
  await page.getByTestId('capital').fill('1000')
  await page.getByTestId('units').fill('5')
  await expect(page.locator('.deals > li').first()).toContainText('5 unidades')
  await expect(page.locator('.deals > li').first()).toContainText(/Pagas en total\s*500/)
})

test('separa los viajes por zona y el premium cambia la ganancia', async ({ page }) => {
  await expect(page.locator('.zone-group[data-zone="blue"] > summary')).toContainText('azul y amarilla')
  const gain = page.locator('.deals .gain strong').first()
  const before = await gain.textContent()
  const routes = page.locator('.deals > li').first().locator('.routes')
  await page.locator('.trip > summary').first().click()
  await expect(routes).toContainText('Segura')
  await expect(routes).toContainText('Rápida')
  await routes.locator('[data-route="fast"] summary').click()
  await expect(routes.locator('[data-route="fast"] li.amarillo').first()).toBeVisible()
  await page.getByTestId('premium-account').check()
  await expect(gain).not.toHaveText(before!)
  await page.getByText('Qué significa cada zona').click()
  await expect(page.locator('.zone-guide')).toContainText('Caerleon')
})
