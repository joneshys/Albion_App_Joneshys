import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { toRecipes } from '../scripts/recipes-transform.mjs'
import { planRefine, type Options, type Recipe } from '../src/lib/refine'
import RefineView from '../src/views/RefineView.vue'

const part = (u: string, c: number) => ({ '@uniquename': u, '@count': String(c) })
const dump = { items: { simpleitem: [
  { '@uniquename': 'T4_PLANKS', craftingrequirements: [
    { craftresource: [part('T4_WOOD', 2), part('T3_PLANKS', 1)] },
    { craftresource: [part('T4_WOOD', 1), part('T1_FACTION_TOKEN', 1), part('T3_PLANKS', 1)] },
  ] },
  { '@uniquename': 'T4_STONEBLOCK', craftingrequirements: { '@amountcrafted': '2', craftresource: [part('T4_ROCK_LEVEL1', 2), part('T3_STONEBLOCK', 2)] } },
  { '@uniquename': 'T2_PLANKS', craftingrequirements: { craftresource: part('T2_WOOD', 1) } },
] } }
const recipe: Recipe = { out: 'T4_PLANKS', outQty: 1, rawQty: 2, prev: 'T3_PLANKS', prevQty: 1 }
const row = (item_id: string, buy: number, sell: number, city = 'Martlock') => ({
  city, item_id, buy_price_max: buy, buy_price_max_date: '2026-01-01T00:00:00',
  sell_price_min: sell, sell_price_min_date: '2026-01-01T00:00:00',
})
const rows = [row('T4_WOOD', 100, 120), row('T4_PLANKS', 500, 600), row('T3_PLANKS', 40, 50)]
const base: Options = { returnRate: 0, tax: 0, fee: 0, how: 'now', city: '' }

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  localStorage.clear()
})

describe('refinado', () => {
  it('lee las recetas y descarta las de fichas de facción', () => {
    const out = toRecipes(dump)
    expect(out.T4_WOOD).toEqual(recipe)
    expect(out['T4_ROCK_LEVEL1@1']).toMatchObject({ out: 'T4_STONEBLOCK', outQty: 2, prevQty: 2 })
    expect(out.T2_WOOD.prev).toBeNull()
    expect(toRecipes(undefined)).toEqual({})
  })

  it('compara con devolución, impuesto y estación', () => {
    expect(planRefine('T4_WOOD', 100, recipe, rows, base)).toMatchObject({ crafts: 50, output: 50, prevNeeded: 50, sellRaw: 10000, refine: 22500, gain: 12500 })
    expect(planRefine('T4_WOOD', 100, recipe, rows, { ...base, returnRate: 20 })).toMatchObject({ crafts: 62, prevNeeded: 50, leftover: 0 })
    expect(planRefine('T4_WOOD', 100, recipe, rows, { ...base, tax: 10, fee: 10 })).toMatchObject({ sellRaw: 9000, refine: 19500 })
    expect(planRefine('T4_WOOD', 101, recipe, rows, base)?.leftover).toBe(1)
  })

  it('explica lo que no se puede comparar', () => {
    expect(planRefine('T4_WOOD', 1, recipe, rows, base)).toMatchObject({ crafts: 0 })
    expect(planRefine('T4_WOOD', 1, recipe, rows, base)?.gain).toBeUndefined()
    expect(planRefine('T4_WOOD', 10, recipe, rows.slice(0, 1), base)?.missing).toHaveLength(2)
    expect(planRefine('T4_WOOD', 10, recipe, rows, { ...base, city: 'Caerleon' })).toBeNull()
  })

  it('muestra el veredicto en pantalla', async () => {
    vi.useFakeTimers()
    localStorage.setItem('forja.inventory', JSON.stringify([{ id: 'T4_WOOD', cantidad: 100 }, { id: 'T1_HIDE', cantidad: 1 }]))
    vi.stubGlobal('fetch', vi.fn(async (url: string) => ({ ok: true, status: 200, json: async () => (url === '/recipes.json' ? { T4_WOOD: recipe } : rows) })))
    const app = mount(RefineView)
    await vi.advanceTimersByTimeAsync(400)
    await flushPromises()
    await app.find('[data-testid="return"]').setValue(0)
    // 8 % de impuesto sin premium: 23.000 refinado frente a 9.200 crudo, menos 2.500 del material anterior.
    expect(app.find('[data-testid="gain"]').text()).toBe('11.300')
    expect(app.text()).toContain('Refina: +11.300')
    expect(app.text()).toContain('No tiene receta')
    await app.findAll('button').find((b) => b.text() === 'Publicar orden')!.trigger('click')
    expect(app.find('.options').text()).toContain('Martlock')
    await app.find('[data-testid="city"]').setValue('Lymhurst')
    expect(app.text()).toContain('Sin precio de venta del crudo')
    app.unmount()
  })

  it('avisa si faltan inventario o recetas', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 404 })))
    const app = mount(RefineView)
    await flushPromises()
    expect(app.text()).toContain('npm run catalog')
    expect(app.text()).toContain('No tienes recursos crudos')
    app.unmount()
  })
})
