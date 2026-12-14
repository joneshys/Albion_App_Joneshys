import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from '../src/App.vue'
import { isStale, maxEnchantOf, quotes, variants } from '../src/lib/resources'
import ResourcesView from '../src/views/ResourcesView.vue'

const row = (city: string, item_id: string, sell: number, buy: number) => ({
  city, item_id, sell_price_min: sell, sell_price_min_date: '2020-01-01T00:00:00',
  buy_price_max: buy, buy_price_max_date: '2020-01-01T00:00:00',
})
const data = [row('Martlock', 'T4_WOOD', 200, 90), row('Lymhurst', 'T4_WOOD', 100, 50), row('Caerleon', 'T4_WOOD', 0, 0)]

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  location.hash = ''
})

describe('recursos', () => {
  it('arma los identificadores según el juego', () => {
    expect(variants('wood', false, 0).map((v) => v.tier)).toEqual([2, 3, 4, 5, 6, 7, 8])
    expect(variants('ore', true, 2)[0]).toEqual({ tier: 4, id: 'T4_METALBAR_LEVEL2', key: 'T4_METALBAR_LEVEL2@2' })
    expect(maxEnchantOf('stone', false)).toBe(3)
    expect(maxEnchantOf('stone', true)).toBe(0)
  })

  it('ordena por conveniencia y descarta precios vacíos', () => {
    expect(quotes(data, 'T4_WOOD', 'buy').map((q) => q.city)).toEqual(['Lymhurst', 'Martlock'])
    expect(quotes(data, 'T4_WOOD', 'sell').map((q) => q.city)).toEqual(['Martlock', 'Lymhurst'])
    expect(quotes(data, 'T4_WOOD', 'buy', ['Martlock'])).toHaveLength(1)
    expect(isStale('2020-01-01T00:00:00')).toBe(true)
  })

  it('muestra precios, filtra y permite reintentar', async () => {
    vi.useFakeTimers()
    const fetcher = vi.fn().mockResolvedValue({ ok: false, status: 500 })
    vi.stubGlobal('fetch', fetcher)
    const app = mount(ResourcesView)
    const settle = async () => {
      await vi.advanceTimersByTimeAsync(300)
      await flushPromises()
    }
    const press = async (text: string) => {
      await app.findAll('button').find((b) => b.text() === text)!.trigger('click')
      await settle()
    }
    await settle()
    expect(app.text()).toContain('HTTP 500')
    fetcher.mockResolvedValue({ ok: true, status: 200, json: async () => data })
    await press('Reintentar')
    await press('Comprar')
    const t4 = () => app.find('[data-tier="4"] [data-best]').text()
    expect(t4()).toBe('100LymhurstAzul/Amar.')
    expect(app.findAll('thead th').map((h) => h.text()).slice(2, 4)).toEqual(['Bridgewatch Azul/Amar.', 'Fort Sterling Azul/Amar.'])
    expect(app.find('[data-tier="4"] [data-city="Martlock"]').text()).toContain('+100%')
    await press('Vender')
    expect(t4()).toBe('90MartlockAzul/Amar.')
    await press('Martlock')
    expect(t4()).toBe('50LymhurstAzul/Amar.')
    await press('.4')
    await press('Piedra')
    expect(app.find('h2').text()).toBe('Piedra .3')
    await press('Refinado')
    expect(app.find('h2').text()).toBe('Bloques de piedra')
    await app.find('select').setValue('europe')
    await settle()
    expect(fetcher.mock.calls.at(-1)![0]).toContain('europe.')
    app.unmount()
  })

  it('cambia de sección con la dirección', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, status: 200, json: async () => [] })))
    const app = mount(App)
    expect(app.find('[aria-current="page"]').text()).toBe('Panel')
    location.hash = '#builds'
    window.dispatchEvent(new HashChangeEvent('hashchange'))
    await flushPromises()
    expect(app.find('[aria-current="page"]').text()).toBe('Builds')
    app.unmount()
  })
})
