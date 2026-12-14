import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import SellPlan from '../src/components/SellPlan.vue'
import { makeLine } from '../src/lib/inventory'
import { advise, byCity, type SellOptions } from '../src/lib/sellplan'
import { origin, premiumAccount } from '../src/lib/settings'

const NOW = Date.parse('2026-01-01T12:00:00Z')
const row = (city: string, item_id: string, buy: number, sell: number, date = '2026-01-01T11:00:00') => ({
  city, item_id, buy_price_max: buy, buy_price_max_date: date, sell_price_min: sell, sell_price_min_date: date,
})
const rows = [
  row('Lymhurst', 'T4_WOOD', 100, 105), row('Martlock', 'T4_WOOD', 90, 200),
  row('Martlock', 'T5_HIDE', 500, 520), row('Thetford', 'T3_WOOD', 0, 50), row('Caerleon', 'T2_WOOD', 10, 0),
  row('Lymhurst', 'T6_WOOD', 100, 0), row('Lymhurst', 'T6_WOOD', 0, 300, '2020-01-01T00:00:00'),
]
const o: SellOptions = { tax: 0, setup: 0, premium: 10, city: '' }

describe('consejo de venta', () => {
  it('elige entre vender ya y publicar', () => {
    expect(advise('T4_WOOD', 10, rows, o, NOW)).toMatchObject({ pick: 'order', now: { total: 1000 }, order: { total: 2000 } })
    expect(advise('T4_WOOD', 10, rows, o, NOW).reason).toContain('puede tardar')
    expect(advise('T5_HIDE', 1, rows, o, NOW).pick).toBe('now')
    expect(advise('T3_WOOD', 1, rows, o, NOW).pick).toBe('order')
    expect(advise('T2_WOOD', 1, rows, o, NOW).pick).toBe('now')
    expect(advise('T8_WOOD', 1, rows, o, NOW).pick).toBeUndefined()
  })

  it('descuenta comisiones, respeta la ciudad y desconfía de datos viejos', () => {
    expect(advise('T4_WOOD', 10, rows, { ...o, tax: 10, setup: 60 }, NOW)).toMatchObject({ pick: 'now', order: { total: 600 } })
    expect(advise('T4_WOOD', 10, rows, { ...o, city: 'Lymhurst' }, NOW)).toMatchObject({ pick: 'now', now: { total: 1000 } })
    const old = [row('Lymhurst', 'X', 100, 0), row('Martlock', 'X', 0, 300, '2020-01-01T00:00:00')]
    expect(advise('X', 1, old, o, NOW).reason).toContain('24 h')
  })

  it('agrupa las ventas por ciudad', () => {
    const stops = byCity(['T4_WOOD', 'T5_HIDE', 'T8_WOOD'].map((id) => advise(id, 10, rows, o, NOW)))
    expect(stops.map((s) => [s.city, s.total])).toEqual([['Martlock', 7000]])
  })

  it('separa la venta segura de la no segura, con sus rutas', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(NOW)
    const data = [row('Lymhurst', 'T4_WOOD', 100, 0), row('Caerleon', 'T4_WOOD', 300, 0)]
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => [{ item_id: 'T4_WOOD', location: 'Lymhurst', data: [{ item_count: 4 }, { item_count: 6 }] }] })))
    const app = mount(SellPlan, { props: { lines: [makeLine('T4_WOOD', 10)!], rows: data, loading: false } })
    await app.find('[data-testid="premium"]').setValue(0)
    expect(app.find('[data-testid="side-safe"]').text()).toContain('Lymhurst920Vendes 1 de 1')
    expect(app.find('[data-testid="side-risky"]').text()).toContain('Caerleon2.760')
    expect(app.find('[data-testid="total"]').text()).toBe('920')
    await app.find('[data-testid="premium-account"]').setValue(true)
    expect(app.find('[data-testid="total"]').text()).toBe('960')
    await app.find('[data-testid="from"]').setValue('Thetford')
    expect(app.find('.routes').text()).toContain('Rápida')
    await app.find('[data-testid="side-risky"]').trigger('click')
    expect(app.find('[data-testid="total"]').text()).toBe('2.880')
    expect(app.find('.routes').text()).toContain('rojos')
    app.unmount()
    premiumAccount.value = false
    expect(localStorage.getItem('forja.origin')).toBe('Thetford')
    origin.value = ''
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })

  it('permite elegir qué y cuánto vender', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(NOW)
    const app = mount(SellPlan, { props: { lines: [makeLine('T4_WOOD', 10)!, makeLine('T8_WOOD', 1)!, makeLine('T2_WOOD', 1)!], rows, loading: false } })
    const plan = () => app.find('[data-testid="plan"]').text()
    const press = (text: string) => app.findAll('button').find((b) => b.text().startsWith(text))!.trigger('click')
    // El «Caerleon» de la comparación, no el de las tarjetas.
    const pressCity = (city: string) => app.findAll('.compare button').find((b) => b.text().startsWith(city))!.trigger('click')
    const qty = () => app.find('[aria-label="Cantidad a vender de Madera T4"]')

    // Por defecto: un solo viaje a la ciudad que más paga.
    expect(plan()).toContain('Lleva todo a')
    expect(plan()).toContain('Martlock')
    expect(plan()).toContain('Sin precio aquí: Madera T8, Madera T2')
    expect(app.find('[data-testid="cash"]').text()).toBe('0')

    await app.find('[data-testid="side-risky"]').trigger('click')
    await press('Repartir')
    expect(plan()).toContain('menos del 2 %')
    await pressCity('Caerleon')
    expect(plan()).toContain('Caerleon')
    expect(app.find('[data-testid="cash"]').text()).toBe('9')
    await app.find('[data-testid="sell-city"]').setValue('')
    expect(app.find('[data-testid="side-risky"]').attributes('aria-pressed')).toBe('true')
    await app.find('[data-testid="side-safe"]').trigger('click')

    await qty().setValue(999)
    expect(qty().element).toHaveProperty('value', '10')
    await qty().setValue(4)
    expect(app.find('[data-testid="total"]').text()).toBe('716')

    await app.find('[data-advice] input[type="checkbox"]').trigger('change')
    expect(app.find('[data-advice="T4_WOOD"] .options').exists()).toBe(false)
    await press('Desmarcar')
    expect(app.text()).toContain('Marca al menos un recurso')
    await press('Marcar todo')
    expect(app.findAll('[data-advice] .options')).toHaveLength(3)
    await app.setProps({ rows: [], loading: true })
    expect(app.text()).toContain('Consultando precios')
    vi.useRealTimers()
  })
})

it('explica que Brecilien no tiene ruta fija', async () => {
  const { default: RoutePair } = await import('../src/components/RoutePair.vue')
  expect(mount(RoutePair, { props: { from: 'Lymhurst', to: 'Brecilien' } }).text()).toContain('brumas')
})
