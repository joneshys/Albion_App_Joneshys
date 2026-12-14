import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from '../src/views/BuildsView.vue'

const items = [{ id: 'T4_2H_BOW', slot: 'main', tier: 4, name: 'Arco de prueba', twoHand: true }]
const prices = [{ item_id: 'T4_2H_BOW@1', city: 'Martlock', sell_price_min: 1500, sell_price_min_date: '2026-01-01T00:00:00' }]
const ok = (data: unknown) => ({ ok: true, status: 200, json: async () => data })

async function start() {
  vi.stubGlobal('fetch', vi.fn(async (url: string) => ok(url === '/catalog.json' ? items : prices)))
  const app = mount(App)
  await flushPromises()
  return app
}
const click = async (app: Awaited<ReturnType<typeof start>>, text: string) => {
  await app.findAll('button').find((b) => b.text().startsWith(text))!.trigger('click')
  await flushPromises()
}

afterEach(() => {
  vi.unstubAllGlobals()
  localStorage.clear()
})

describe('aplicación', () => {
  it('arma, calcula, guarda, quita y borra una build', async () => {
    const app = await start()
    expect(app.text()).toContain('Aún no tienes builds')
    await app.find('[data-slot="main"]').trigger('click')
    await app.find('.picker input').setValue('zzz')
    expect(app.text()).toContain('Sin resultados')
    await app.find('.picker input').setValue('arco')
    await app.find('.result').trigger('click')
    expect(app.find('[data-slot="off"]').attributes('disabled')).toBeDefined()

    await app.findAll('[aria-label="Encantamiento de Arma"] option')[1].setValue()
    await click(app, 'Calcular coste')
    expect(app.find('tr.best').text()).toContain('Martlock')
    expect(app.text()).toContain('Arco de prueba .1')

    await app.find('form').trigger('submit')
    expect(app.text()).toContain('Build guardada')
    expect(localStorage.getItem('forja.builds')).toContain('Sin nombre')

    await app.find('[aria-label="Quitar Arma"]').trigger('click')
    expect(app.text()).toContain('Equipa al menos una pieza')
    await click(app, 'Sin nombre')
    await click(app, 'Nueva')

    vi.stubGlobal('confirm', () => false)
    await app.find('[aria-label="Borrar Sin nombre"]').trigger('click')
    expect(app.text()).not.toContain('Build borrada')
    vi.stubGlobal('confirm', () => true)
    await app.find('[aria-label="Borrar Sin nombre"]').trigger('click')
    expect(app.text()).toContain('Build borrada')
  })

  it('importa y exporta, y rechaza un archivo malo', async () => {
    const app = await start()
    const input = app.find('input[type="file"]')
    const load = async (content: string) => {
      Object.defineProperty(input.element, 'files', { value: [new File([content], 'b.json')], configurable: true })
      await input.trigger('change')
      await flushPromises()
    }
    await load('{}')
    expect(app.text()).toContain('No se importó')
    await load(JSON.stringify([{ id: '1', name: 'Importada', notes: '', activity: 'zvz', slots: {} }]))
    expect(app.text()).toContain('Importadas: 1')

    const create = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:x')
    await click(app, 'Exportar')
    expect(create).toHaveBeenCalled()
  })

  it('explica cómo generar el catálogo si falta', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 404 })))
    const app = mount(App)
    await flushPromises()
    expect(app.text()).toContain('npm run catalog')
  })
})
