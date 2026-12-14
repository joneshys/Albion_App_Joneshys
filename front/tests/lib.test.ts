import { afterEach, describe, expect, it, vi } from 'vitest'
import { toCatalog } from '../scripts/catalog-transform.mjs'
import { equip, filterBuilds, iconUrl, loadBuilds, newBuild, parseBuilds, saveBuilds, upsert } from '../src/lib/builds'
import { age, fetchPrices, summarize } from '../src/lib/prices'
import type { Item } from '../src/lib/types'

const bow: Item = { id: 'T4_2H_BOW', slot: 'main', tier: 4, name: 'Arco de prueba', twoHand: true }
const shield: Item = { id: 'T4_OFF_SHIELD', slot: 'off', tier: 4, name: 'Escudo', twoHand: false }
const catalog = new Map([bow, shield].map((i) => [i.id, i]))
const row = (city: string, item_id: string, sell_price_min: number) => ({
  city, item_id, sell_price_min, sell_price_min_date: '2026-01-01T00:00:00',
})

afterEach(() => {
  vi.unstubAllGlobals()
  localStorage.clear()
})

describe('catálogo', () => {
  it('conserva solo piezas equipables y comerciables', () => {
    const named = (UniqueName: string) => ({ UniqueName, LocalizedNames: { 'ES-ES': UniqueName } })
    const out = toCatalog([
      named('T4_2H_BOW'), named('T4_MEAL_SOUP'), named('T4_2H_TOOL_PICK'), named('T4_WOOD'),
      named('UNIQUE_X'), { UniqueName: 'T4_BAG' }, { UniqueName: 'T4_OFF_X', LocalizedNames: {} }, {},
    ])
    expect(out.map((i) => [i.id, i.slot, i.twoHand])).toEqual([
      ['T4_2H_BOW', 'main', true], ['T4_MEAL_SOUP', 'food', false],
    ])
    const raw = { items: { weapon: [{ '@uniquename': 'T4_2H_BOW', '@shopsubcategory1': 'bow' }], x: { '@uniquename': 'Y' } } }
    expect(toCatalog([named('T4_2H_BOW')], raw)[0].cat).toBe('bow')
  })
})

describe('builds', () => {
  it('un arma a dos manos vacía la mano secundaria', () => {
    const withShield = equip(newBuild(), shield, catalog)
    const withBow = equip(withShield, bow, catalog)
    expect(withBow.slots.off).toBeUndefined()
    expect(equip(withBow, shield, catalog).slots.off).toBeUndefined()
  })

  it('guarda, carga, actualiza y filtra', () => {
    const build = equip({ ...newBuild(), name: 'A' }, bow, catalog)
    expect(saveBuilds([build])).toBe(true)
    expect(loadBuilds()).toEqual([build])
    expect(upsert([build], [{ ...build, name: 'B' }])).toHaveLength(1)
    expect(filterBuilds([build], 'solo', 'ARCO', catalog)).toHaveLength(1)
    expect(filterBuilds([build], 'zvz', '', catalog)).toHaveLength(0)
    expect(filterBuilds([newBuild()], '', 'arco', catalog)).toHaveLength(0)
    expect(iconUrl({ id: 'T4_2H_BOW', enchant: 2 })).toContain('T4_2H_BOW%402.png')
  })

  it('rechaza datos no válidos', () => {
    const base = { id: '1', name: 'x', notes: '', activity: 'solo', slots: {} }
    const bad = [
      '{}', '[null]',
      JSON.stringify([{ ...base, activity: 'toString' }]),
      JSON.stringify([{ ...base, slots: { main: { id: '../x', enchant: 0 } } }]),
      JSON.stringify([{ ...base, slots: { main: { id: 'T4_2H_BOW', enchant: 9 } } }]),
    ]
    for (const json of bad) expect(() => parseBuilds(json)).toThrow()
  })

  it('tolera almacenamiento dañado o bloqueado', () => {
    localStorage.setItem('forja.builds', 'roto')
    expect(loadBuilds()).toEqual([])
    vi.stubGlobal('localStorage', { setItem: () => { throw new Error('lleno') } })
    expect(saveBuilds([])).toBe(false)
  })
})

describe('precios', () => {
  it('marca ciudades incompletas y elige la más barata completa', () => {
    const result = summarize(['a', 'b'], [
      row('Caerleon', 'a', 10), row('Martlock', 'a', 30), row('Martlock', 'b', 40), row('Thetford', 'b', 0),
    ])
    expect(result.bestCity).toBe('Martlock')
    expect(result.cities.find((c) => c.city === 'Caerleon')).toMatchObject({ total: 10, missing: 1 })
    expect(result.cheapest[0].best?.city).toBe('Caerleon')
    expect(summarize([], []).bestCity).toBe('')
  })

  it('usa caché y explica los errores', async () => {
    expect(await fetchPrices('west', [])).toEqual([])
    const fetcher = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => [] })
    vi.stubGlobal('fetch', fetcher)
    await fetchPrices('west', ['T4_BAG'], 0)
    await fetchPrices('west', ['T4_BAG'], 1000)
    expect(fetcher).toHaveBeenCalledTimes(1)
    fetcher.mockResolvedValue({ ok: false, status: 429 })
    await expect(fetchPrices('east', ['T4_BAG'])).rejects.toThrow('esperar')
    fetcher.mockResolvedValue({ ok: false, status: 500 })
    await expect(fetchPrices('europe', ['T4_BAG'])).rejects.toThrow('500')
  })

  it('expresa la antigüedad', () => {
    const now = Date.parse('2026-01-03T00:00:00Z')
    expect(age('', now)).toBe('—')
    expect(age('2026-01-02T23:30:00', now)).toBe('hace 30 min')
    expect(age('2026-01-02T00:00:00', now)).toBe('hace 24 h')
    expect(age('2025-12-30T00:00:00', now)).toBe('hace 4 días')
  })
})
