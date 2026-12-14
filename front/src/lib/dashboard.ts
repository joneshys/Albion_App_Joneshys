import type { PriceRow } from './prices'
import { SAFE_CITIES, ZONE_IDS, worstZone, ZONES, type ZoneId } from './zones'
import { isStale, quotes, RESOURCES, variants, type Quote, type ResourceKey } from './resources'

export interface Entry { resource: ResourceKey; tier: number; id: string; key: string }

/** Los cinco recursos en todos sus niveles, para el estado y encantamiento elegidos. */
export function entries(refined: boolean, enchant: number): Entry[] {
  return (Object.keys(RESOURCES) as ResourceKey[]).flatMap((resource) => {
    const max = RESOURCES[resource][refined ? 'refinedEnchant' : 'rawEnchant']
    return enchant > max ? [] : variants(resource, refined, enchant).map((v) => ({ resource, ...v }))
  })
}

/** Qué ciudad real paga más en un nivel, y si fuera de ellas pagan más; los sin datos al final. */
export function bestSales(rows: PriceRow[], list: Entry[], tier: number, now = Date.now()) {
  const sales = list
    .filter((e) => e.tier === tier)
    .map((e) => {
      const all = quotes(rows, e.key, 'sell')
      const safe = all.filter((q) => SAFE_CITIES.includes(q.city))
      // Un precio de hace días no decide el viaje si alguna ciudad tiene uno reciente.
      const fresh = safe.filter((q) => !isStale(q.date, now))
      const pool = fresh.length ? fresh : safe
      const best = pool[0]
      // Cuánto saca de ventaja a la siguiente ciudad real.
      const second = pool[1]
      const lead = best && second ? Math.round((best.price / second.price - 1) * 100) : undefined
      const risk = all.find((q) => !SAFE_CITIES.includes(q.city) && q.price > (best?.price ?? 0))
      const tied = pool.filter((q) => q.price === best?.price)
      return { ...e, safe, tied, best, second, lead, risk }
    })
    .sort((a, b) => (b.best?.price ?? 0) - (a.best?.price ?? 0))

  // En los empates gana la ciudad que más recursos concentra: menos viajes.
  const wins = new Map<string, number>()
  for (const s of sales) for (const q of s.tied) wins.set(q.city, (wins.get(q.city) ?? 0) + 1)
  return sales.map((s) => {
    const best = [...s.tied].sort((a, b) => wins.get(b.city)! - wins.get(a.city)!)[0]
    return { ...s, best, second: s.tied.find((q) => q !== best) ?? s.second }
  })
}

export interface Trade extends Entry { from: Quote; to: Quote; profit: number; percent: number }

/** Precios a los que publicar una orden: el de venta más bajo de cada ciudad, sin los disparatados. */
function orderPrices(rows: PriceRow[], id: string): Quote[] {
  const list = quotes(rows, id, 'buy')
  const median = list[Math.floor((list.length - 1) / 2)]?.price ?? 0
  return list.filter((q) => q.price <= median * 1.3)
}

/** Comprar ya en una ciudad y vender ya en otra. Sin impuestos. */
export function trades(
  rows: PriceRow[], list: Entry[], options: { includeStale: boolean; by: 'percent' | 'profit'; now?: number; sell?: 'now' | 'order' },
): Trade[] {
  const usable = (q: Quote) => options.includeStale || !isStale(q.date, options.now)
  return list
    .flatMap((e) => {
      const buys = quotes(rows, e.key, 'buy').filter(usable)
      const sells = options.sell === 'order' ? orderPrices(rows, e.key).filter(usable) : quotes(rows, e.key, 'sell').filter(usable)
      let best: Trade | undefined
      for (const from of buys)
        for (const to of sells) {
          const profit = to.price - from.price
          if (from.city === to.city || profit <= 0 || (best && profit <= best.profit)) continue
          best = { ...e, from, to, profit, percent: Math.round((profit / from.price) * 100) }
        }
      return best ? [best] : []
    })
    .sort((a, b) => b[options.by] - a[options.by])
}

export interface Trip extends Trade { units: number; invest: number; income: number; gain: number; ratio: number }

/** Lleva cada oportunidad a un viaje real: lo que alcanza la plata y cabe en la carga. */
export function trips(
  list: Trade[], o: { capital: number; maxUnits: number; tax: number; by: 'percent' | 'profit' },
): Trip[] {
  const net = 1 - Math.min(Math.max(o.tax || 0, 0), 100) / 100
  return list
    .flatMap((t) => {
      const units = Math.max(0, Math.floor(Math.min((o.capital || 0) / t.from.price, o.maxUnits || 0)))
      const invest = units * t.from.price
      const income = Math.round(units * t.to.price * net)
      const gain = income - invest
      // La relación se calcula por unidad y sin redondear, para que el orden sea exacto.
      const ratio = (t.to.price * net - t.from.price) / t.from.price
      return units && gain > 0 ? [{ ...t, units, invest, income, gain, ratio, percent: Math.round(ratio * 100) }] : []
    })
    .sort((a, b) => (o.by === 'percent' ? b.ratio - a.ratio || b.gain - a.gain : b.gain - a.gain || b.ratio - a.ratio))
}

/**
 * Viajes separados por la zona más peligrosa que exige cada uno. Si vendiendo ya no se
 * llena el grupo, `orders` lo completa con viajes que publican una orden de venta.
 */
export function tripsByZone(
  rows: PriceRow[], list: Entry[],
  o: { includeStale: boolean; capital: number; maxUnits: number; tax: number; setup?: number; by: 'percent' | 'profit'; now?: number },
) {
  return ZONE_IDS.map((zone: ZoneId) => {
    // Cada grupo compara con la zona azul más la suya: así no se oculta un viaje seguro por otro peligroso.
    const open: readonly string[] = [...ZONES.blue.cities, ...ZONES[zone].cities]
    const inZone = rows.filter((r) => open.includes(r.city))
    const find = (sell: 'now' | 'order') =>
      trips(
        trades(inZone, list, { ...o, sell }).filter((t) => worstZone(t.from.city, t.to.city) === zone),
        { ...o, tax: o.tax + (sell === 'order' ? (o.setup ?? 0) : 0) },
      )
    const limit = zone === 'blue' ? 8 : 4
    const fresh = find('now').slice(0, limit)
    const shown = new Set(fresh.map((t) => t.key))
    const orders = find('order').filter((t) => !shown.has(t.key)).slice(0, limit - fresh.length)
    return { zone, trips: fresh, orders }
  })
}
