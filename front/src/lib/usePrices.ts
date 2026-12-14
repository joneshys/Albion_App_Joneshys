import { onBeforeUnmount, ref, watch } from 'vue'
import { fetchPrices, type PriceRow, type Region } from './prices'

/** Servidor elegido, compartido entre pantallas. */
export const region = ref<Region>('west')

export function usePrices(ids: () => string[]) {
  const rows = ref<PriceRow[]>([])
  const loading = ref(false)
  const error = ref('')
  let request = 0
  let timer: ReturnType<typeof setTimeout> | undefined

  async function load() {
    const current = ++request
    loading.value = true
    error.value = ''
    try {
      const result = await fetchPrices(region.value, ids())
      if (current === request) rows.value = result
    } catch (e) {
      if (current !== request) return
      rows.value = []
      error.value = e instanceof Error ? e.message : String(e)
    } finally {
      if (current === request) loading.value = false
    }
  }

  // La espera evita una ráfaga de consultas (y el 429) al pulsar varios filtros seguidos.
  watch(
    [() => ids().join(), region],
    () => {
      request++
      rows.value = []
      loading.value = true
      clearTimeout(timer)
      timer = setTimeout(load, 250)
    },
    { immediate: true },
  )
  onBeforeUnmount(() => clearTimeout(timer))

  return { rows, loading, error, load }
}
