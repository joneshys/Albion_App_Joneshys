import { onBeforeUnmount, ref, watch } from 'vue'
import type { Region } from './prices'
import { region } from './usePrices'

interface HistoryRow { location: string; item_id: string; data?: { item_count: number; avg_price?: number }[] }
export type Volume = Map<string, number>

const TTL = 30 * 60_000
const cache = new Map<string, { at: number; volume: Volume }>()
export const volumeKey = (id: string, city: string) => `${city}|${id}`
/** Precio medio al que de verdad se vendió; vive en el mismo mapa que las unidades. */
export const priceKey = (id: string, city: string) => `media|${city}|${id}`

/** Unidades vendidas al día, promedio de los días con dato en la última semana. */
export async function fetchVolume(r: Region, pairs: [string, string][], now = Date.now()): Promise<Volume> {
  if (!pairs.length) return new Map()
  const list = (i: 0 | 1) => [...new Set(pairs.map((p) => p[i]))].sort().map(encodeURIComponent).join(',')
  const from = new Date(now - 7 * 86_400_000)
  const url =
    `https://${r}.albion-online-data.com/api/v2/stats/history/${list(0)}.json?locations=${list(1)}` +
    `&qualities=1&time-scale=24&date=${from.getUTCMonth() + 1}-${from.getUTCDate()}-${from.getUTCFullYear()}`
  const hit = cache.get(url)
  if (hit && now - hit.at < TTL) return hit.volume
  const response = await fetch(url)
  if (!response.ok) throw new Error(`HTTP ${response.status}`)
  const volume: Volume = new Map()
  for (const row of (await response.json()) as HistoryRow[])
    if (row.data?.length) {
      const units = row.data.reduce((sum, d) => sum + d.item_count, 0)
      volume.set(volumeKey(row.item_id, row.location), Math.round(units / row.data.length))
      const paid = row.data.reduce((sum, d) => sum + d.item_count * (d.avg_price ?? 0), 0)
      if (paid) volume.set(priceKey(row.item_id, row.location), Math.round(paid / units))
    }
  cache.set(url, { at: now, volume })
  return volume
}

/** El volumen es un extra: si la consulta falla, la pantalla sigue sin él. */
export function useVolume(pairs: () => [string, string][]) {
  const volume = ref<Volume>(new Map())
  let timer: ReturnType<typeof setTimeout> | undefined
  let request = 0
  watch(
    [() => pairs().map((p) => p.join('|')).sort().join(), region],
    () => {
      const current = ++request
      clearTimeout(timer)
      timer = setTimeout(async () => {
        const result = await fetchVolume(region.value, pairs()).catch((): Volume => new Map())
        if (current === request) volume.value = result
      }, 400)
    },
    { immediate: true },
  )
  onBeforeUnmount(() => clearTimeout(timer))
  return volume
}
