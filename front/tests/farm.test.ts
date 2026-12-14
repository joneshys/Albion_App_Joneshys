import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import Farm from '../src/components/Farm.vue'
import { farmable, spots, type Zone } from '../src/lib/farm'
import { applyTrade, makeLine } from '../src/lib/inventory'
import { origin } from '../src/lib/settings'
import InventoryView from '../src/views/InventoryView.vue'

const zone = (name: string, color: number, maps: number, extra: Zone['extra'] = {}): Zone => ({
  name, color, biome: 'bosque', nodes: { WOOD4: 200 }, extra, enchanted: { 4: color * 10 + 10 }, far: { Lymhurst: maps },
})
const zones = [zone('Lejos', 0, 12), zone('Cerca', 0, 1), zone('Rica', 2, 4, { WOOD4: 80 }), { ...zone('Aislada', 1, 0), far: {} }]

describe('dónde farmear', () => {
  it('ordena por nodos y cercanía, separa por color y marca las ricas', () => {
    const [blue, yellow, red] = spots(zones, 'T4_WOOD', 'Lymhurst')
    expect(blue.map((s) => s.zone.name)).toEqual(['Cerca', 'Lejos'])
    expect(yellow[0].maps).toBeUndefined()
    expect(red[0]).toMatchObject({ nodes: 280, rich: true, enchanted: undefined })
    expect(spots(zones, 'T4_WOOD_LEVEL1@1', 'Lymhurst')[2][0].enchanted).toBe(30)
    expect(spots(zones, 'T8_ORE', 'Lymhurst')).toEqual([[], [], []])
  })

  it('lista solo lo crudo, sumando sitios, por precio', () => {
    const lines = [makeLine('T4_WOOD', 5)!, makeLine('T4_WOOD', 5, 'Lymhurst')!, makeLine('T4_HIDE', 1)!, makeLine('T4_PLANKS', 9)!]
    expect(farmable(lines, (id) => (id === 'T4_HIDE' ? 200 : 100))).toEqual([
      { id: 'T4_HIDE', have: 1, price: 200 }, { id: 'T4_WOOD', have: 10, price: 100 },
    ])
  })

  it('muestra las zonas, recuerda de dónde sales y avisa si faltan datos', async () => {
    const date = new Date().toISOString().slice(0, 19)
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(zones))))
    origin.value = ''
    const lines = [makeLine('T4_WOOD', 10)!, makeLine('T8_ORE', 1)!]
    const view = mount(Farm, { props: { lines, rows: [{ item_id: 'T4_WOOD', city: 'Lymhurst', buy_price_max: 90, buy_price_max_date: date, sell_price_min: 0, sell_price_min_date: date }] } })
    await flushPromises()
    const wood = view.find('[data-farm="T4_WOOD"]').text()
    expect(wood).toContain('90 c/u')
    expect(wood).toContain('a 1 mapas')
    expect(wood).toContain('zona rica')
    expect(wood).toContain('sin camino')
    expect(view.find('[data-farm="T8_ORE"]').text()).toContain('Tierras Lejanas')
    await view.find('[data-testid="farm-from"]').setValue('Martlock')
    expect(origin.value).toBe('Martlock')
    await view.setProps({ lines: [2, 3, 4, 5, 6, 7, 8].flatMap((t) => [makeLine(`T${t}_WOOD`, 1)!, makeLine(`T${t}_HIDE`, 1)!]) })
    expect(view.findAll('.farm-item')).toHaveLength(8)
    await view.find('[data-testid="farm-more"]').trigger('click')
    expect(view.findAll('.farm-item')).toHaveLength(14)
    await view.setProps({ lines: [] })
    expect(view.text()).toContain('No tienes recursos crudos')
    view.unmount()
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}')))
    const broken = mount(Farm, { props: { lines, rows: [] } })
    await flushPromises()
    expect(broken.find('[role="alert"]').text()).toContain('npm run farm')
    vi.unstubAllGlobals()
  })
})

describe('vendido y refinado', () => {
  beforeEach(() => localStorage.clear())

  it('descuenta primero del sitio indicado y suma lo producido', () => {
    const lines = [makeLine('T4_WOOD', 10)!, makeLine('T4_WOOD', 10, 'Lymhurst')!]
    expect(applyTrade(lines, [{ id: 'T4_WOOD', qty: 15 }], ['Lymhurst', ''], [{ id: 'T4_PLANKS', qty: 7, place: 'Fort Sterling' }])
      .map((l) => [l.refined, l.place ?? '', l.qty])).toEqual(expect.arrayContaining([[false, '', 5], [true, 'Fort Sterling', 7]]))
    expect(applyTrade(lines, [{ id: 'T4_WOOD', qty: 99 }], [])).toEqual([])
  })

  it('«ya lo vendí» y «ya lo refiné» cambian el inventario y se pueden deshacer', async () => {
    const date = new Date().toISOString().slice(0, 19)
    const at = (item_id: string, buy: number) => ({ item_id, city: 'Fort Sterling', buy_price_max: buy, buy_price_max_date: date, sell_price_min: 0, sell_price_min_date: date })
    const recipe = { out: 'T4_PLANKS', outQty: 1, rawQty: 2, prev: null, prevQty: 0, focus: 10 }
    vi.stubGlobal('fetch', vi.fn(async (url: string) =>
      new Response(JSON.stringify(url === '/recipes.json' ? { T4_WOOD: recipe } : url.includes('/prices/') ? [at('T4_WOOD', 10), at('T4_PLANKS', 500), at('T4_HIDE', 50)] : []))))
    localStorage.setItem('forja.inventory', JSON.stringify([{ id: 'T4_WOOD', cantidad: 100 }, { id: 'T4_HIDE', cantidad: 3 }]))
    const view = mount(InventoryView)
    await vi.waitFor(() => expect(view.find('[data-refined="T4_WOOD"]').exists()).toBe(true), { timeout: 3000 })
    const stored = () => localStorage.getItem('forja.inventory')!
    await view.find('[data-testid="focus"]').setValue(1000)
    await view.find('[data-refined="T4_WOOD"]').trigger('click')
    expect(stored()).toContain('T4_PLANKS')
    expect(stored()).not.toContain('"T4_WOOD","cantidad":100')
    expect(Number(localStorage.getItem('forja.focus'))).toBeLessThan(1000)
    await view.find('[data-testid="undo"]').trigger('click')
    expect(stored()).not.toContain('T4_PLANKS')
    expect(localStorage.getItem('forja.focus')).toBe('1000')
    await vi.waitFor(() => expect(view.find('[data-sold="T4_HIDE"]').exists()).toBe(true), { timeout: 3000 })
    await view.find('[data-sold="T4_HIDE"]').trigger('click')
    expect(stored()).not.toContain('T4_HIDE')
    await view.find('[data-testid="undo"]').trigger('click')
    expect(stored()).toContain('T4_HIDE')
    await vi.waitFor(() => expect(view.find('[data-testid="sold-all"]').exists()).toBe(true), { timeout: 3000 })
    await view.find('[data-testid="sold-all"]').trigger('click')
    expect(stored()).not.toContain('T4_HIDE')
    view.unmount()
    vi.unstubAllGlobals()
  })
})
