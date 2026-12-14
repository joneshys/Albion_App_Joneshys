import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { appraise, lineId, loadInventory, makeLine, merge, parseInventory, saveInventory } from '../src/lib/inventory'
import InventoryView from '../src/views/InventoryView.vue'

const NOW = Date.parse('2026-01-02T00:00:00Z')
const row = (city: string, item_id: string, buy: number, sell: number) => ({
  city, item_id, buy_price_max: buy, buy_price_max_date: '2026-01-01T23:00:00',
  sell_price_min: sell, sell_price_min_date: '2026-01-01T23:00:00',
})
const data = [row('Lymhurst', 'T4_WOOD', 100, 110), row('Martlock', 'T4_WOOD', 90, 200), row('Martlock', 'T5_HIDE', 500, 600)]
const file = JSON.stringify([{ id: 'T4_WOOD', cantidad: 10 }, { id: 'T5_HIDE', cantidad: 2 }])

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  localStorage.clear()
})

describe('inventario', () => {
  it('acepta solo recursos que existen', () => {
    expect(lineId(makeLine('T4_WOOD_LEVEL3@3', 42)!)).toBe('T4_WOOD_LEVEL3@3')
    expect(makeLine('T1_HIDE', 3)?.resource).toBe('hide')
    for (const [id, qty] of [['T1_ORE', 1], ['T3_WOOD_LEVEL1@1', 1], ['T4_STONEBLOCK_LEVEL1@1', 1], ['T4_BAG', 1], ['T4_WOOD', 0], ['T4_WOOD', 1.5]] as const)
      expect(makeLine(id, qty)).toBeNull()
    expect(() => parseInventory('{}')).toThrow()
    expect(() => parseInventory('[null]')).toThrow('línea 1')
  })

  it('suma repetidos y tolera almacenamiento bloqueado', () => {
    const lines = merge([makeLine('T4_WOOD', 1)!, makeLine('T4_WOOD', 2)!])
    expect(lines).toHaveLength(1)
    expect(saveInventory(lines)).toBe(true)
    expect(loadInventory()[0].qty).toBe(3)
    vi.stubGlobal('localStorage', { getItem: () => 'roto', setItem: () => { throw new Error('lleno') } })
    expect(loadInventory()).toEqual([])
    expect(saveInventory(lines)).toBe(false)
  })

  it('compara una sola ciudad contra repartir', () => {
    const now = appraise(parseInventory(file), data, 'now', NOW)
    expect(now.split).toBe(2000)
    expect(now.cities[0]).toMatchObject({ city: 'Martlock', total: 1900, found: 2 })
    expect(appraise(parseInventory(file), data, 'order', NOW).split).toBe(3200)
  })

  it('importa, edita, añade, quita y exporta', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(NOW)
    const fetcher = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => data })
    vi.stubGlobal('fetch', fetcher)
    const app = mount(InventoryView)
    const settle = async () => {
      await vi.advanceTimersByTimeAsync(300)
      await flushPromises()
    }
    const input = app.find('input[type="file"]')
    const upload = async (content: string) => {
      Object.defineProperty(input.element, 'files', { value: [new File([content], 'i.json')], configurable: true })
      await input.trigger('change')
      await vi.waitFor(() => expect(app.find('[role="status"]').text()).not.toBe(''))
      await settle()
    }
    expect(app.text()).toContain('está vacío')
    await upload('{}')
    expect(app.text()).toContain('No se importó')
    await upload(file)
    expect(app.find('.group summary strong').text()).toBe('1.000')
    expect(app.find('[data-line="T5_HIDE"]').text()).toContain('Solo una ciudad')

    const qty = app.find('[aria-label="Cantidad de Madera T4"]')
    await qty.setValue(20)
    await settle()
    expect(app.find('[data-line="T4_WOOD"] .total').text()).toBe('2.000')
    await qty.setValue(0)
    expect((qty.element as HTMLInputElement).value).toBe('20')

    await app.find('[data-testid="add-qty"]').setValue(5)
    await app.find('form').trigger('submit')
    expect(app.find('[aria-label="Cantidad de Madera T4"]').element).toHaveProperty('value', '25')
    await app.find('[data-testid="add-qty"]').setValue(0)
    await app.find('form').trigger('submit')
    expect(app.text()).toContain('mayor que cero')

    await app.findAll('button').find((b) => b.text() === 'Mis recursos')!.trigger('click')
    expect(app.find('[aria-pressed="true"]').text()).toBe('Mis recursos')
    await app.find('[aria-label="Quitar Piel T5"]').trigger('click')
    await settle()
    expect(app.findAll('.stock li')).toHaveLength(1)

    const create = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:x')
    await app.findAll('button').find((b) => b.text() === 'Exportar')!.trigger('click')
    expect(create).toHaveBeenCalled()
    app.unmount()
  })
})
