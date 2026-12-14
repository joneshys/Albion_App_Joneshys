export const REGIONS = { west: 'América', europe: 'Europa', east: 'Asia' } as const
export type Region = keyof typeof REGIONS

// En orden de riesgo: primero las ciudades reales.
export const CITIES = ['Bridgewatch', 'Fort Sterling', 'Lymhurst', 'Martlock', 'Thetford', 'Caerleon', 'Brecilien']

export interface PriceRow { item_id: string; city: string; sell_price_min: number; sell_price_min_date: string; buy_price_max?: number; buy_price_max_date?: string }

const TTL = 5 * 60_000
const cache = new Map<string, { at: number; rows: PriceRow[] }>()

export async function fetchPrices(region: Region, ids: string[], now = Date.now()): Promise<PriceRow[]> {
  if (!ids.length) return []
  const items = [...new Set(ids)].sort().map(encodeURIComponent).join(',')
  const url =
    `https://${region}.albion-online-data.com/api/v2/stats/prices/${items}.json` +
    `?locations=${CITIES.map(encodeURIComponent).join(',')}&qualities=1`
  const hit = cache.get(url)
  if (hit && now - hit.at < TTL) return hit.rows
  const response = await fetch(url).catch(() => {
    throw new Error('Sin conexión con el servicio de precios')
  })
  if (response.status === 429) throw new Error('El servicio de precios pide esperar un momento')
  if (!response.ok) throw new Error(`No se pudieron obtener los precios (HTTP ${response.status})`)
  const body: unknown = await response.json().catch(() => null)
  if (!Array.isArray(body)) throw new Error('El servicio de precios respondió algo inesperado')
  const rows = body.filter((r): r is PriceRow => !!r && typeof r === 'object')
  cache.set(url, { at: now, rows })
  return rows
}

export interface CityCost { city: string; total: number; missing: number; oldest: string }

export function summarize(ids: string[], rows: PriceRow[]) {
  const price = new Map<string, PriceRow>()
  for (const r of rows) if (r.sell_price_min > 0) price.set(`${r.city}|${r.item_id}`, r)

  const cities: CityCost[] = CITIES.map((city) => {
    const found = ids.map((id) => price.get(`${city}|${id}`)).filter((r): r is PriceRow => !!r)
    return {
      city,
      total: found.reduce((sum, r) => sum + r.sell_price_min, 0),
      missing: ids.length - found.length,
      oldest: found.map((r) => r.sell_price_min_date).sort()[0] ?? '',
    }
  }).sort((a, b) => a.missing - b.missing || a.total - b.total)

  const cheapest = ids.map((id) => {
    const options = CITIES.map((c) => price.get(`${c}|${id}`)).filter((r): r is PriceRow => !!r)
    options.sort((a, b) => a.sell_price_min - b.sell_price_min)
    return { id, best: options[0] }
  })

  return { cities, cheapest, bestCity: ids.length && cities[0].missing === 0 ? cities[0].city : '' }
}

/** Antigüedad de una fecha UTC sin zona, como la entrega la API. */
export function age(date: string, now = Date.now()): string {
  if (!date) return '—'
  const minutes = Math.max(0, Math.round((now - Date.parse(`${date}Z`)) / 60_000))
  if (minutes < 60) return `hace ${minutes} min`
  if (minutes < 2880) return `hace ${Math.round(minutes / 60)} h`
  return `hace ${Math.round(minutes / 1440)} días`
}
