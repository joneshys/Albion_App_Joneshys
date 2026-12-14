import { refineAdvice, returnRate } from '../src/lib/refinadvice'
import Strategy from '../src/components/Strategy.vue'
import { bestMove, strategy } from '../src/lib/strategy'
import { bestSales, entries } from '../src/lib/dashboard'
import { fetchPrices } from '../src/lib/prices'
// Casos límite: fallos de red y de guardado, filtros y avisos.
import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, nextTick } from 'vue'
import CostTable from '../src/components/CostTable.vue'
import ItemPicker from '../src/components/ItemPicker.vue'
import MarketOptions from '../src/components/MarketOptions.vue'
import { fetchVolume, useVolume, volumeKey } from '../src/lib/history'
import { combine, makeLine, merge, parseInventory, serialize } from '../src/lib/inventory'
import { premiumAccount, risky, salesTax } from '../src/lib/settings'
import { region } from '../src/lib/usePrices'
import type { Item } from '../src/lib/types'
import BuildsView from '../src/views/BuildsView.vue'
import InventoryView from '../src/views/InventoryView.vue'

const ok = (data: unknown) => ({ ok: true, status: 200, json: async () => data })
const file = async (app: ReturnType<typeof mount>, content: string, selector = 'input[type="file"]') => {
  const input = app.find(selector)
  Object.defineProperty(input.element, 'files', { value: [new File([content], 'x.json')], configurable: true })
  await input.trigger('change')
  await flushPromises()
}
const click = async (app: ReturnType<typeof mount>, text: string) => {
  await app.findAll('button').find((b) => b.text() === text)!.trigger('click')
  await flushPromises()
}

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  localStorage.clear()
  premiumAccount.value = false
  risky.value = false
  region.value = 'west'
})

describe('volumen vendido', () => {
  it('promedia, guarda media hora y no rompe si falla', async () => {
    const rows = [{ item_id: 'A', location: 'Martlock', data: [{ item_count: 10 }, { item_count: 30 }] }, { item_id: 'B', location: 'Martlock', data: [] }, { item_id: 'C', location: 'Martlock' }]
    const fetcher = vi.fn(async () => ok(rows))
    vi.stubGlobal('fetch', fetcher)
    expect(await fetchVolume('west', [])).toEqual(new Map())
    const first = await fetchVolume('west', [['A', 'Martlock']], 1_000)
    expect([...first]).toEqual([[volumeKey('A', 'Martlock'), 20]])
    await fetchVolume('west', [['A', 'Martlock']], 2_000)
    expect(fetcher).toHaveBeenCalledTimes(1)
    await fetchVolume('west', [['A', 'Martlock']], 1_000 + 31 * 60_000)
    expect(fetcher).toHaveBeenCalledTimes(2)

    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 429 })))
    await expect(fetchVolume('europe', [['A', 'Martlock']])).rejects.toThrow('429')
    vi.useFakeTimers()
    region.value = 'east'
    const app = mount(defineComponent({ setup: () => ({ volume: useVolume(() => [['Z', 'Thetford']]) }), template: '<i>{{ volume.size }}</i>' }))
    await vi.advanceTimersByTimeAsync(500)
    expect(app.text()).toBe('0')
    app.unmount()
  })
})

describe('ajustes e inventario', () => {
  it('recuerda premium y riesgo', async () => {
    const app = mount(MarketOptions, { props: { zones: true } })
    await click(app, 'Con roja y brumas')
    expect(localStorage.getItem('forja.risky')).toBe('1')
    await click(app, 'Ciudades reales')
    expect(localStorage.getItem('forja.risky')).toBe('0')
    await app.find('input').setValue(true)
    expect([salesTax.value, localStorage.getItem('forja.premium')]).toEqual([4, '1'])
  })

  it('valida cantidades y archivos', () => {
    expect(makeLine('T4_WOOD', 1.5)).toBeNull()
    expect(makeLine('T3_WOOD_LEVEL1@1', 1)).toBeNull()
    expect(makeLine('T4_NADA', 1)).toBeNull()
    expect(merge([makeLine('T4_PLANKS', 1)!, makeLine('T4_WOOD', 999_999)!, makeLine('T4_WOOD', 999_999)!])[0].qty).toBeLessThan(2_000_000)
    expect(() => parseInventory('{}')).toThrow('lista')
    expect(() => parseInventory('[null]')).toThrow()
  })

  it('carga las capturas, pregunta antes de reemplazar y explica los fallos', async () => {
    let captures: unknown = { ok: false, status: 404 }
    vi.stubGlobal('fetch', vi.fn(async (url: string) => (url === '/inventario.json' ? captures : ok([]))))
    const app = mount(InventoryView)
    await click(app, 'Cargar mis capturas')
    expect(app.text()).toContain('No encontré')

    captures = { ok: true, status: 200, text: async () => JSON.stringify([{ id: 'T4_WOOD', cantidad: 5 }]) }
    await click(app, 'Cargar mis capturas')
    expect(app.find('[data-line="T4_WOOD"]').exists()).toBe(true)
    vi.stubGlobal('confirm', () => false)
    captures = { ok: true, status: 200, text: async () => JSON.stringify([{ id: 'T5_WOOD', cantidad: 5 }]) }
    await click(app, 'Cargar mis capturas')
    expect(app.find('[data-line="T5_WOOD"]').exists()).toBe(false)
    await file(app, JSON.stringify([{ id: 'T6_WOOD', cantidad: 1 }]))
    expect(app.find('[data-line="T6_WOOD"]').exists()).toBe(false)

    await app.find('[data-testid="add-qty"]').setValue(0)
    await app.find('form.add').trigger('submit')
    expect(app.text()).toContain('número entero')
    await file(app, 'x'.repeat(200_001))
    expect(app.text()).toContain('demasiado grande')
    const input = app.find('[aria-label="Cantidad de Madera T4"]')
    await input.setValue('0')
    await input.trigger('change')
    expect((input.element as HTMLInputElement).value).toBe('5')

    vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => { throw new Error('lleno') }, clear: () => {} })
    await app.find('[aria-label="Quitar Madera T4"]').trigger('click')
    expect(app.text()).toContain('no permitió guardar')
    app.unmount()
  })
})

describe('builds', () => {
  const items: Item[] = [
    { id: 'T4_MAIN_SWORD', slot: 'main', tier: 4, name: 'Espada', twoHand: false, cat: 'sword' },
    { id: 'T5_MAIN_SWORD', slot: 'main', tier: 5, name: 'Espada', twoHand: false, cat: 'sword' },
    { id: 'T4_2H_BOW', slot: 'main', tier: 4, name: 'Arco', twoHand: true, cat: 'bow' },
    { id: 'T3_MEAL', slot: 'food', tier: 3, name: 'Sopa', twoHand: false, cat: 'food' },
  ]

  it('filtra el selector por tipo y nivel, y cierra', async () => {
    const app = mount(ItemPicker, { props: { slot_: 'main', items } })
    await app.find('[data-testid="category"]').setValue('bow')
    expect(app.findAll('.result')).toHaveLength(1)
    await app.find('[data-testid="category"]').setValue('')
    await app.findAll('select').at(-1)!.findAll('option')[1].setValue()
    await app.find('[aria-label="Cerrar"]').trigger('click')
    await app.find('dialog').trigger('cancel')
    await app.find('dialog').trigger('click')
    expect(app.emitted('close')).toHaveLength(3)
    app.unmount()
    const food = mount(ItemPicker, { props: { slot_: 'food', items } })
    await nextTick()
    expect(food.findAll('.result')).toHaveLength(1)
    food.unmount()
  })

  it('cambia el nivel, rechaza archivos enormes y avisa si no puede guardar', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ok(items)))
    const app = mount(BuildsView)
    await flushPromises()
    await app.find('[data-slot="main"]').trigger('click')
    await app.findAll('.result').find((r) => r.text().includes('Espada'))!.trigger('click')
    const tier = app.find('[aria-label="Nivel de Arma"]')
    await tier.findAll('option')[1].setValue()
    expect((tier.element as HTMLSelectElement).value).toBe('T5_MAIN_SWORD')
    await file(app, 'x'.repeat(1_000_001))
    expect(app.text()).toContain('demasiado grande')
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => { throw new Error('lleno') }, clear: () => {} })
    await app.find('form').trigger('submit')
    expect(app.text()).toContain('no permitió guardar')
    await app.find('[data-testid="build-search"]').setValue('nada')
    expect(app.text()).toContain('Sin resultados')
  })

  it('muestra el coste incompleto y los errores de precios', async () => {
    const fetcher = vi.fn(async () => ({ ok: false, status: 429 }))
    vi.stubGlobal('fetch', fetcher as never)
    const app = mount(CostTable, { props: { ids: ['T4_X@1', 'T4_Y'], catalog: new Map() } })
    await click(app, 'Calcular coste')
    expect(app.text()).toContain('esperar')
    await app.find('select').setValue('europe')
    vi.stubGlobal('fetch', vi.fn(async () => ok([{ item_id: 'T4_Y', city: 'Martlock', sell_price_min: 10, sell_price_min_date: '2026-01-01T00:00:00' }])))
    await click(app, 'Calcular coste')
    expect(app.text()).toContain('incompleto: faltan 1')
    expect(app.text()).toContain('Sin datos')
    expect(app.text()).toContain('T4_X .1')
  })
})

describe('análisis de datos y fallos', () => {
  const now = Date.parse('2026-01-10T00:00:00Z')
  const row = (item_id: string, city: string, price: number, date = '2026-01-09T23:00:00') =>
    ({ item_id, city, sell_price_min: 0, sell_price_min_date: '', buy_price_max: price, buy_price_max_date: date })

  it('no recomienda un precio viejo si hay uno reciente, salvo que no haya otro', () => {
    const list = entries(false, 0)
    const rows = [row('T4_WOOD', 'Lymhurst', 500, '2026-01-01T00:00:00'), row('T4_WOOD', 'Martlock', 90), row('T4_ORE', 'Thetford', 50, '2026-01-01T00:00:00')]
    const sales = bestSales(rows, list, 4, now)
    expect(sales.find((s) => s.resource === 'wood')!.best!.city).toBe('Martlock')
    expect(sales.find((s) => s.resource === 'ore')!.best!.city).toBe('Thetford')
  })

  it('en un empate junta los recursos en la misma ciudad', () => {
    const rows = [row('T4_WOOD', 'Martlock', 90), row('T4_ORE', 'Lymhurst', 50), row('T4_ORE', 'Martlock', 50)]
    const ore = bestSales(rows, entries(false, 0), 4, now).find((s) => s.resource === 'ore')!
    expect([ore.best!.city, ore.second!.city, ore.lead]).toEqual(['Martlock', 'Lymhurst', 0])
  })

  it.each([
    [() => Promise.reject(new TypeError('Failed to fetch')), 'Sin conexión'],
    [() => Promise.resolve(new Response('{"x":1}')), 'respondió algo inesperado'],
    [() => Promise.resolve(new Response('<html>')), 'respondió algo inesperado'],
  ])('explica en español una respuesta rota', async (reply, message) => {
    vi.stubGlobal('fetch', vi.fn(reply))
    await expect(fetchPrices('east', [`T4_${message}`])).rejects.toThrow(message)
    vi.unstubAllGlobals()
  })
})

describe('capturas nuevas', () => {
  it('se cargan solas una vez, muestran las imágenes y se pueden deshacer', async () => {
    localStorage.setItem('forja.inventory', JSON.stringify([{ id: 'T4_ORE', cantidad: 1 }]))
    localStorage.removeItem('forja.captures')
    vi.stubGlobal('fetch', vi.fn(async (url: string) => new Response(
      url === '/capturas/index.json' ? JSON.stringify({ version: 'v1', archivos: ['Banco_1.png', '../x.png'] })
        : url === '/inventario.json' ? JSON.stringify([{ id: 'T4_WOOD', cantidad: 7 }]) : '[]',
    )))
    const view = mount(InventoryView)
    await vi.waitFor(() => expect(view.find('[data-testid="undo"]').exists()).toBe(true))
    expect(view.findAll('.shots img')).toHaveLength(1)
    expect(localStorage.getItem('forja.inventory')).toContain('T4_WOOD')
    await view.find('[data-testid="undo"]').trigger('click')
    expect(localStorage.getItem('forja.inventory')).toContain('T4_ORE')
    view.unmount()
    const again = mount(InventoryView)
    await flushPromises()
    expect(again.find('[data-testid="undo"]').exists()).toBe(false)
    again.unmount()
    localStorage.clear()
    vi.unstubAllGlobals()
  })
})

describe('dónde está cada cosa', () => {
  it('guarda el sitio, lo separa y lo junta al vender', () => {
    const lines = parseInventory(JSON.stringify([{ id: 'T4_WOOD', cantidad: 2, lugar: 'Lymhurst' }, { id: 'T4_WOOD', cantidad: 3 }]))
    expect(lines.map((l) => [l.place ?? '', l.qty])).toEqual([['', 3], ['Lymhurst', 2]])
    expect(combine(lines).map((l) => l.qty)).toEqual([5])
    expect(serialize(lines)).toContain('"lugar": "Lymhurst"')
    expect(() => parseInventory('[{"id":"T4_WOOD","cantidad":1,"lugar":"Narnia"}]')).toThrow()
    expect(() => parseInventory('[{"id":"T4_WOOD","cantidad":1,"lugar":5}]')).toThrow()
  })

  it('filtra por sitio y permite mover un recurso', async () => {
    localStorage.setItem('forja.inventory', JSON.stringify([{ id: 'T4_WOOD', cantidad: 2, lugar: 'Lymhurst' }]))
    vi.stubGlobal('fetch', vi.fn(async () => new Response('[]')))
    const view = mount(InventoryView)
    expect(view.findAll('.places button').map((b) => b.find('.title').text())).toEqual(['Todo', 'Personaje', 'Banco · Bridgewatch', 'Banco · Fort Sterling', 'Banco · Lymhurst', 'Banco · Martlock', 'Banco · Thetford', 'Banco · Caerleon', 'Banco · Brecilien'])
    await view.find('[data-place=""]').trigger('click')
    expect(view.find('[data-testid="empty-place"]').text()).toContain('Personaje')
    await view.find('[data-place="Lymhurst"]').trigger('click')
    expect(localStorage.getItem('forja.origin')).toBe('Lymhurst')
    await view.find('.move select').setValue('')
    expect(localStorage.getItem('forja.inventory')).not.toContain('lugar')
    view.unmount()
    localStorage.clear()
    vi.unstubAllGlobals()
  })
})

describe('capturas y datos a salvo', () => {
  it('renuevan solo sus sitios, avisan de lo repartido y se pueden deshacer tras recargar', async () => {
    localStorage.setItem('forja.inventory', JSON.stringify([
      { id: 'T4_ORE', cantidad: 4, lugar: 'Martlock' }, { id: 'T4_WOOD', cantidad: 1, lugar: 'Lymhurst' },
    ]))
    vi.stubGlobal('fetch', vi.fn(async (url: string) => new Response(
      url === '/capturas/index.json' ? JSON.stringify({ version: 'v2', archivos: [] })
        : url === '/inventario.json' ? JSON.stringify([{ id: 'T4_WOOD', cantidad: 7, lugar: 'Lymhurst' }]) : '[]',
    )))
    const view = mount(InventoryView)
    await vi.waitFor(() => expect(view.find('[data-testid="undo"]').exists()).toBe(true))
    expect(localStorage.getItem('forja.inventory')).toContain('T4_ORE')
    expect(view.find('[data-testid="pickup"]').text()).toContain('2 sitios')
    view.unmount()
    const reloaded = mount(InventoryView)
    await reloaded.find('[data-testid="undo"]').trigger('click')
    expect(localStorage.getItem('forja.inventory')).toContain('"cantidad": 1')
    expect(localStorage.getItem('forja.inventory.prev')).toBeNull()
    reloaded.unmount()
    localStorage.clear()
    vi.unstubAllGlobals()
  })
})

describe('mejor jugada', () => {
  const now = Date.parse('2026-01-10T00:00:00Z')
  const fresh = '2026-01-09T23:00:00'
  const row = (item_id: string, city: string, buy: number, sell = 0, date = fresh) =>
    ({ item_id, city, buy_price_max: buy, buy_price_max_date: date, sell_price_min: sell, sell_price_min_date: date })
  const options = { tax: 0, setup: 0, now }

  it('elige entre vender y publicar, y la ciudad que más deja', () => {
    const rows = [row('T4_HIDE', 'Lymhurst', 100, 200), row('T4_ORE', 'Lymhurst', 100, 105), row('T4_ORE', 'Martlock', 900, 0, '2026-01-01T00:00:00')]
    const result = strategy([{ id: 'T4_HIDE', qty: 10 }, { id: 'T4_ORE', qty: 10 }], rows, options)
    expect(result.city).toBe('Lymhurst')
    expect(result.moves.map((m) => m.action)).toEqual(['order', 'now'])
    expect(result.split).toBeGreaterThanOrEqual(result.total)
  })

  it('sin precios recientes no recomienda nada', () => {
    const result = strategy([{ id: 'T4_WOOD', qty: 1 }], [row('T4_WOOD', 'Lymhurst', 100, 100, '2026-01-01T00:00:00')], options)
    expect([result.total, result.moves[0].action]).toEqual([0, undefined])
  })

  it('usa el bono de la ciudad especializada', () => {
    expect([returnRate('T4_WOOD', 'Fort Sterling'), returnRate('T4_WOOD', 'Lymhurst'), returnRate('T4_HIDE', 'Martlock', true)]).toEqual([36.7, 15.3, 53.9])
  })

  it('dice qué refinar, dónde, con qué y dónde vender, sin contar dos veces', async () => {
    const recent = new Date().toISOString().slice(0, 19)
    const at = (item_id: string, city: string, buy: number, sell = 0) => row(item_id, city, buy, sell, recent)
    const recipes = {
      T4_WOOD: { out: 'T4_PLANKS', outQty: 1, rawQty: 2, prev: 'T3_PLANKS', prevQty: 1 },
      T4_HIDE: { out: 'T4_LEATHER', outQty: 1, rawQty: 2, prev: null, prevQty: 0 },
    }
    vi.stubGlobal('fetch', vi.fn(async () => new Response('[]')))
    const view = mount(Strategy, { props: {
      lines: [makeLine('T4_WOOD', 100)!, makeLine('T3_PLANKS', 500)!, makeLine('T4_HIDE', 10)!],
      rows: [at('T4_WOOD', 'Lymhurst', 100), at('T4_PLANKS', 'Lymhurst', 600), at('T3_PLANKS', 'Fort Sterling', 40, 50), at('T4_HIDE', 'Lymhurst', 500), at('T4_LEATHER', 'Lymhurst', 10)],
      recipes, loading: false,
    } })
    const card = view.find('[data-refine="Fort Sterling"]').text()
    expect(card).toContain('Tablas T4')
    expect(card).toContain('tuyas')
    expect(view.text()).toContain('No refines (1)')
    const stops = view.findAll('.city-stop').map((s) => s.text()).join()
    expect(stops).toContain('Piel T4')
    expect(stops).not.toContain('Madera T4')
    await view.setProps({ rows: [at('T4_HIDE', 'Lymhurst', 500), at('T4_LEATHER', 'Lymhurst', 10)] })
    expect(view.find('[data-testid="no-refine"]').exists()).toBe(true)
    view.unmount()
    vi.unstubAllGlobals()
  })
})

describe('bancos de todas las ciudades y ramas del plan', () => {
  const recent = new Date().toISOString().slice(0, 19)
  const at = (item_id: string, buy: number, sell = 0) =>
    ({ item_id, city: 'Lymhurst', buy_price_max: buy, buy_price_max_date: recent, sell_price_min: sell, sell_price_min_date: recent })

  it('explica cómo llenar un banco vacío sin mover tu posición', async () => {
    localStorage.clear()
    localStorage.setItem('forja.inventory', JSON.stringify([{ id: 'T4_WOOD', cantidad: 2, lugar: 'Lymhurst' }]))
    vi.stubGlobal('fetch', vi.fn(async (url: string) => new Response(url === '/recipes.json' ? '{}' : '[]')))
    const view = mount(InventoryView)
    await view.find('[data-place="Fort Sterling"]').trigger('click')
    expect(view.find('[data-testid="empty-place"]').text()).toContain('Banco_1_Fort_Sterling.png')
    await view.find('[data-place=""]').trigger('click')
    expect(view.find('[data-testid="empty-place"]').text()).toContain('Personaje_1.png')
    view.unmount()
    localStorage.clear()
    vi.unstubAllGlobals()
  })

  it('manda comprar lo que falta, publica refinado y avisa si llevas de más', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify([
      { item_id: 'T4_HIDE', location: 'Lymhurst', data: [{ item_count: 1 }] },
    ]))))
    const view = mount(Strategy, { props: {
      lines: [makeLine('T4_WOOD', 100)!, makeLine('T4_HIDE', 30)!],
      rows: [at('T4_WOOD', 10), at('T4_PLANKS', 0, 900), at('T3_PLANKS', 0, 5), at('T4_HIDE', 100, 200)],
      recipes: { T4_WOOD: { out: 'T4_PLANKS', outQty: 1, rawQty: 2, prev: 'T3_PLANKS', prevQty: 1 } }, loading: true,
    } })
    expect(view.find('[data-refine]').text()).toContain('compra')
    expect(view.find('[data-refine]').text()).toContain('Publica orden')
    await vi.waitFor(() => expect(view.text()).toContain('llevas de más'), { timeout: 2000 })
    await view.setProps({ rows: [] })
    expect(view.text()).toContain('Calculando')
    view.unmount()
    vi.unstubAllGlobals()
  })
})

describe('consejos por ciudad', () => {
  const recent = new Date().toISOString().slice(0, 19)
  const at = (item_id: string, city: string, buy: number) =>
    ({ item_id, city, buy_price_max: buy, buy_price_max_date: recent, sell_price_min: 0, sell_price_min_date: recent })

  it('agrupa por ciudad, sin desviarse por poca cosa, y deja ver el viaje único', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('[]')))
    const view = mount(Strategy, { props: {
      lines: [makeLine('T4_WOOD', 100)!, makeLine('T4_HIDE', 10)!, makeLine('T4_ORE', 10)!],
      rows: [
        at('T4_WOOD', 'Lymhurst', 100), at('T4_HIDE', 'Lymhurst', 100), at('T4_HIDE', 'Martlock', 103),
        at('T4_ORE', 'Lymhurst', 100), at('T4_ORE', 'Thetford', 300),
      ],
      recipes: {}, loading: false,
    } })
    expect(view.findAll('.city-stop').map((s) => s.attributes('data-stop'))).toEqual(['Lymhurst', 'Thetford'])
    expect(view.find('[data-stop="Lymhurst"]').text()).toContain('Piel T4')
    await view.find('[data-testid="one-trip"]').trigger('click')
    expect(view.findAll('.city-stop')).toHaveLength(1)
    expect(view.text()).toContain('Repartiendo por ciudades')
    view.unmount()
    vi.unstubAllGlobals()
  })
})

describe('consejos sensatos', () => {
  const recent = new Date().toISOString().slice(0, 19)
  const at = (item_id: string, city: string, buy: number, sell = 0) =>
    ({ item_id, city, buy_price_max: buy, buy_price_max_date: recent, sell_price_min: sell, sell_price_min_date: recent })
  const options = { tax: 0, setup: 0 }

  it('no manda vender a precio de saldo', () => {
    const rows = [at('T4_HIDE', 'Lymhurst', 5), at('T4_HIDE', 'Martlock', 0, 900), at('T4_HIDE', 'Thetford', 0, 950)]
    const move = bestMove('T4_HIDE', 3, rows.slice(0, 1).concat(rows.slice(1)), 'Lymhurst', options)
    expect([move.action, move.total]).toEqual([undefined, 0])
  })

  it('no añade paradas que casi no aportan', () => {
    const rows = [
      at('T4_WOOD', 'Lymhurst', 1000), at('T4_HIDE', 'Lymhurst', 100), at('T4_HIDE', 'Martlock', 110),
    ]
    const result = strategy([{ id: 'T4_WOOD', qty: 100 }, { id: 'T4_HIDE', qty: 10 }], rows, options)
    expect(result.stops.map((s) => s.city)).toEqual(['Lymhurst'])
  })
})

describe('historial de ventas', () => {
  it('avisa si la orden pide mucho más de lo que se ha pagado', async () => {
    const recent = new Date().toISOString().slice(0, 19)
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify([
      { item_id: 'T4_HIDE', location: 'Lymhurst', data: [{ item_count: 100, avg_price: 120 }, { item_count: 300, avg_price: 160 }] },
    ]))))
    const view = mount(Strategy, { props: {
      lines: [makeLine('T4_HIDE', 10)!], recipes: {}, loading: false,
      rows: [{ item_id: 'T4_HIDE', city: 'Lymhurst', buy_price_max: 100, buy_price_max_date: recent, sell_price_min: 300, sell_price_min_date: recent }],
    } })
    await vi.waitFor(() => expect(view.text()).toContain('de media a 150'), { timeout: 2000 })
    expect(view.text()).toContain('tu orden pide bastante más')
    view.unmount()
    vi.unstubAllGlobals()
  })
})

describe('refinado encadenado', () => {
  it('alimenta el nivel siguiente con lo recién refinado sin contar la plata dos veces', () => {
    const now = Date.parse('2026-01-10T00:00:00Z')
    const d = '2026-01-09T23:00:00'
    const at = (item_id: string, buy: number, sell = 0) =>
      ({ item_id, city: 'Fort Sterling', buy_price_max: buy, buy_price_max_date: d, sell_price_min: sell, sell_price_min_date: d })
    const recipes = {
      T2_WOOD: { out: 'T2_PLANKS', outQty: 1, rawQty: 1, prev: null, prevQty: 0 },
      T3_WOOD: { out: 'T3_PLANKS', outQty: 1, rawQty: 2, prev: 'T2_PLANKS', prevQty: 1 },
    }
    const rows = [at('T2_WOOD', 10), at('T2_PLANKS', 100, 120), at('T3_WOOD', 10), at('T3_PLANKS', 500)]
    const [low, high] = refineAdvice([{ id: 'T2_WOOD', qty: 63 }, { id: 'T3_WOOD', qty: 100 }], recipes, rows, { tax: 0, setup: 0, fee: 0, focus: 0, now })
    expect(high.made).toBeGreaterThan(0)
    expect([high.buy + high.made, low.keep]).toEqual([high.plan.prevNeeded, high.made])
    // Plata real: lo que se vende de cada nivel, menos lo que se compra.
    expect(low.money + high.money).toBe(
      (low.plan.output - low.keep) * low.plan.refinedSale!.price + low.plan.leftover * 10 + high.plan.output * 500 + high.plan.leftover * 10 - high.buy * 120,
    )
  })
})

describe('reparto del foco', () => {
  const now = Date.parse('2026-01-10T00:00:00Z')
  const d = '2026-01-09T23:00:00'
  const at = (item_id: string, buy: number) =>
    ({ item_id, city: 'Fort Sterling', buy_price_max: buy, buy_price_max_date: d, sell_price_min: 0, sell_price_min_date: d })
  const recipes = {
    T4_WOOD: { out: 'T4_PLANKS', outQty: 1, rawQty: 2, prev: null, prevQty: 0, focus: 50 },
    T5_WOOD: { out: 'T5_PLANKS', outQty: 1, rawQty: 3, prev: null, prevQty: 0, focus: 100 },
  }
  const rows = [at('T4_WOOD', 10), at('T4_PLANKS', 100), at('T5_WOOD', 500), at('T5_PLANKS', 5000)]
  const items = [{ id: 'T4_WOOD', qty: 100 }, { id: 'T5_WOOD', qty: 100 }]
  const run = (focus: number) => refineAdvice(items, recipes, rows, { tax: 0, setup: 0, fee: 0, focus, now })

  it('gasta primero donde cada punto deja más y no pasa de lo que hay', () => {
    const [low, high] = run(1000)
    expect([low.focused, high.focused, high.spent]).toEqual([0, 10, 1000])
    expect(high.focusGain).toBeGreaterThan(0)
    expect(high.money).toBeGreaterThan(run(0)[1].money)
    const all = run(1_000_000)
    expect(all.every((t) => t.focused === t.plan.crafts)).toBe(true)
    expect(run(0).every((t) => !t.focused && !t.spent)).toBe(true)
  })

  it('se escribe en la pantalla, se recuerda y explica cuánto usa', async () => {
    const recent = new Date().toISOString().slice(0, 19)
    vi.stubGlobal('fetch', vi.fn(async () => new Response('[]')))
    const view = mount(Strategy, { props: {
      lines: [makeLine('T5_WOOD', 100)!], recipes, loading: false,
      rows: rows.map((r) => ({ ...r, buy_price_max_date: recent })),
    } })
    await view.find('[data-testid="focus"]').setValue(1000)
    expect(view.find('[data-testid="focus-use"]').text()).toContain('1.000')
    expect(view.text()).toContain('Sin foco: las otras')
    expect(localStorage.getItem('forja.focus')).toBe('1000')
    await view.find('[data-testid="focus"]').setValue('')
    expect(view.find('[data-testid="focus-use"]').exists()).toBe(false)
    view.unmount()
    vi.unstubAllGlobals()
  })
})

describe('lo que queda fuera de la ruta', () => {
  it('dice dónde se vendería en vez de darlo por sin precio', async () => {
    const recent = new Date().toISOString().slice(0, 19)
    const at = (item_id: string, city: string, buy: number) =>
      ({ item_id, city, buy_price_max: buy, buy_price_max_date: recent, sell_price_min: 0, sell_price_min_date: recent })
    vi.stubGlobal('fetch', vi.fn(async () => new Response('[]')))
    const view = mount(Strategy, { props: {
      lines: [makeLine('T4_WOOD', 1000)!, makeLine('T4_HIDE', 1)!, makeLine('T4_ORE', 1)!], recipes: {}, loading: false,
      rows: [at('T4_WOOD', 'Lymhurst', 100), at('T4_HIDE', 'Thetford', 90)],
    } })
    const away = view.find('[data-testid="elsewhere"]').text()
    expect(away).toContain('Piel T4')
    expect(away).toContain('en Thetford')
    expect(view.text()).toContain('guárdalos: Mineral T4')
    await view.find('[data-testid="one-trip"]').trigger('click')
    expect(view.find('[data-testid="elsewhere"]').text()).toContain('en Thetford')
    view.unmount()
    vi.unstubAllGlobals()
  })
})
