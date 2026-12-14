import { flushPromises, mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import ItemPicker from '../src/components/ItemPicker.vue'
import { atTier, categoryLabel, maxEnchant, toFamilies } from '../src/lib/catalog'
import type { Item, Slot } from '../src/lib/types'

const item = (id: string, slot: Slot, tier: number, name: string, cat: string): Item => ({ id, slot, tier, name, cat, twoHand: false })
const items = [
  item('T6_MAIN_SWORD', 'main', 6, 'Espada ancha del maestro', 'sword'),
  item('T4_MAIN_SWORD', 'main', 4, 'Espada ancha del iniciado', 'sword'),
  item('T5_MAIN_AXE', 'main', 5, 'Hacha de guerra del experto', 'axe'),
  item('T4_MEAL_STEW', 'food', 4, 'Guiso de cabra', ''),
  item('T8_MEAL_STEW', 'food', 8, 'Guiso de ternera', ''),
]

describe('modelos', () => {
  it('agrupa por modelo y deja la comida separada', () => {
    const families = toFamilies(items)
    expect(families.map((f) => f.name)).toEqual(['Espada ancha', 'Guiso de cabra', 'Guiso de ternera', 'Hacha de guerra'])
    expect(families[0].items.map((i) => i.tier)).toEqual([4, 6])
    expect(atTier(families[0], 8).tier).toBe(6)
  })

  it('limita el encantamiento y traduce categorías', () => {
    expect(maxEnchant(items[0])).toBe(4)
    expect(maxEnchant({ ...items[0], tier: 3 })).toBe(0)
    expect(maxEnchant(items[3])).toBe(3)
    expect([categoryLabel('sword'), categoryLabel('accessoires_capes_martlock')]).toEqual(['Espada', 'Martlock'])
  })

  it('el selector filtra por tipo y nivel', async () => {
    const app = mount(ItemPicker, { props: { slot_: 'main', items } })
    expect(app.findAll('.result')).toHaveLength(2)
    await app.findAll('[data-testid="category"] option')[1].setValue()
    expect(app.find('.result').text()).toContain('Espada ancha')
    await app.findAll('[data-testid="picker-tier"] option')[5].setValue()
    await app.find('.result').trigger('click')
    expect((app.emitted('pick')![0] as Item[])[0].id).toBe('T6_MAIN_SWORD')
    await app.find('input').setValue('zzz')
    expect(app.text()).toContain('Sin resultados')
    await app.find('[aria-label="Cerrar"]').trigger('click')
    expect(app.emitted('close')).toBeTruthy()
    app.unmount()
    await flushPromises()
  })
})
