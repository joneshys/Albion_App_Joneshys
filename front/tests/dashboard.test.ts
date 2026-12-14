import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from '../src/App.vue'
import { bestSales, entries, trades, trips, tripsByZone } from '../src/lib/dashboard'
import { route, worstZone, zoneOf } from '../src/lib/zones'
import DashboardView from '../src/views/DashboardView.vue'

const NOW = Date.parse('2026-01-02T00:00:00Z')
const row = (city: string, item_id: string, sell: number, buy: number, date = '2026-01-01T23:00:00') => ({
  city, item_id, sell_price_min: sell, sell_price_min_date: date, buy_price_max: buy, buy_price_max_date: date,
})
const data = [
  row('Martlock', 'T4_WOOD', 100, 90), row('Lymhurst', 'T4_WOOD', 200, 150),
  row('Martlock', 'T4_ORE', 1000, 0), row('Caerleon', 'T4_ORE', 0, 1100),
  row('Thetford', 'T4_HIDE', 10, 0), row('Brecilien', 'T4_HIDE', 0, 90, '2020-01-01T00:00:00'),
]

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  location.hash = ''
})

describe('panel', () => {
  it('respeta los encantamientos que existen', () => {
    expect(entries(false, 0)).toHaveLength(35)
    expect(entries(true, 1).some((e) => e.resource === 'stone')).toBe(false)
  })

  it('ordena ventas y oportunidades, y excluye datos viejos', () => {
    const list = entries(false, 0)
    expect(bestSales(data, list, 4).slice(0, 1).map((c) => [c.resource, c.best?.city])).toEqual([['wood', 'Lymhurst']])
    expect(bestSales(data, list, 4).find((c) => c.resource === 'ore')?.risk?.city).toBe('Caerleon')
    const byPercent = trades(data, list, { includeStale: false, by: 'percent', now: NOW })
    expect(byPercent.map((t) => [t.resource, t.profit, t.percent])).toEqual([['wood', 50, 50], ['ore', 100, 10]])
    expect(trades(data, list, { includeStale: false, by: 'profit', now: NOW })[0].resource).toBe('ore')
    expect(trades(data, list, { includeStale: true, by: 'percent', now: NOW })[0].resource).toBe('hide')
  })

  it('convierte cada oportunidad en un viaje y ordena de verdad', () => {
    const list = trades(data, entries(false, 0), { includeStale: false, by: 'percent', now: NOW })
    const o = { capital: 10_000, maxUnits: 999, tax: 0, by: 'profit' as const }
    expect(trips(list, o).map((t) => [t.resource, t.units, t.invest, t.gain])).toEqual([['wood', 100, 10_000, 5_000], ['ore', 10, 10_000, 1_000]])
    expect(trips(list, { ...o, maxUnits: 5 }).map((t) => t.resource)).toEqual(['ore', 'wood'])
    expect(trips(list, { ...o, maxUnits: 5, by: 'percent' }).map((t) => t.percent)).toEqual([50, 10])
    expect(trips(list, { ...o, tax: 20 }).map((t) => t.resource)).toEqual(['wood'])
    expect(trips(list, { ...o, capital: 50 })).toEqual([])
  })

  it('separa los viajes por la zona que exigen', () => {
    expect([zoneOf('Lymhurst'), zoneOf('Caerleon'), zoneOf('Brecilien'), zoneOf('?')]).toEqual(['blue', 'red', 'mists', 'mists'])
    expect(worstZone('Lymhurst', 'Caerleon')).toBe('red')
    const [safe, fast] = route('Thetford', 'Fort Sterling')
    expect([safe.maps, safe.yellow, fast.maps, fast.yellow > 0]).toEqual([8, 0, 7, true])
    expect(safe.steps[0].name).toBe('Thetford')
    expect(route('Fort Sterling', 'Thetford')[0].steps[0].name).toBe('Fort Sterling')
    expect(route('Martlock', 'Thetford').map((r) => r.title)).toEqual(['Segura y rápida'])
    const city = route('Lymhurst', 'Caerleon')
    expect(city[0].red).toBeGreaterThan(0)
    expect(city[0].steps.at(-1)!.name).toBe('Caerleon')
    expect(route('Lymhurst', 'Brecilien')).toEqual([])
    const groups = tripsByZone(data, entries(false, 0), { includeStale: true, capital: 10_000, maxUnits: 999, tax: 0, by: 'profit', now: NOW })
    expect(groups.map((g) => [g.zone, g.trips.map((t) => t.resource)])).toEqual([['blue', ['wood']], ['red', ['ore']], ['mists', ['hide']]])
  })

  it('completa con viajes publicando orden cuando vender ya no alcanza', () => {
    const data2 = [
      row('Martlock', 'T4_WOOD', 100, 90), row('Lymhurst', 'T4_WOOD', 200, 150),
      row('Martlock', 'T4_ORE', 100, 90), row('Lymhurst', 'T4_ORE', 120, 95),
      // Un precio disparatado no cuenta como orden.
      row('Martlock', 'T4_HIDE', 100, 90), row('Thetford', 'T4_HIDE', 101, 90), row('Lymhurst', 'T4_HIDE', 900, 90),
    ]
    const o = { includeStale: false, capital: 10_000, maxUnits: 999, tax: 8, setup: 2.5, by: 'profit' as const, now: NOW }
    const [blue] = tripsByZone(data2, entries(false, 0), o)
    expect([blue.trips.map((t) => t.resource), blue.orders.map((t) => [t.resource, t.to.price, t.income])])
      .toEqual([['wood'], [['ore', 120, 10_740]]])
  })

  it('filtra, informa errores y enlaza con el detalle', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(NOW)
    const fetcher = vi.fn().mockResolvedValue({ ok: false, status: 503 })
    vi.stubGlobal('fetch', fetcher)
    const app = mount(DashboardView)
    const settle = async () => {
      await vi.advanceTimersByTimeAsync(300)
      await flushPromises()
    }
    const press = async (text: string) => {
      await app.findAll('button').find((b) => b.text() === text)!.trigger('click')
      await settle()
    }
    await settle()
    expect(app.text()).toContain('HTTP 503')
    fetcher.mockResolvedValue({ ok: true, status: 200, json: async () => data })
    await press('Reintentar')
    expect(app.find('.cards').text()).toContain('No segura: Caerleon paga 1.100')
    expect(app.find('.stop h3').text()).toContain('Lleva a')
    expect(app.findAll('.compare-cities tbody td.best').length).toBeGreaterThan(0)
    expect(app.findAll('.deals > li')).toHaveLength(2)
    await app.find('[data-testid="stale"]').setValue(true)
    await press('Mejor %')
    expect(app.find('[data-testid="explain"]').text()).toContain('por cada 100')
    await app.find('[data-testid="capital"]').setValue(50_000)
    expect(app.findAll('.deals > li')).toHaveLength(3)
    expect(app.find('.sale').attributes('href')).toBe('#recursos/wood/0/0')
    await app.findAll('[data-testid="tier"] option')[0].setValue()
    expect(app.text()).toContain('Sin datos')
    await press('.1')
    expect(app.text()).toContain('unidad de T4')
    await press('Refinado')
    expect(app.text()).toContain('Lingotes')
    app.unmount()
  })

  it('abre el recurso indicado en la dirección', () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, status: 200, json: async () => [] })))
    location.hash = '#recursos/ore/1/2'
    const app = mount(App)
    expect(app.find('.resources h2').text()).toBe('Lingotes .2')
    app.unmount()
  })
})
