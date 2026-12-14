import type { PriceRow } from './prices'
import { isStale, quotes, type Quote } from './resources'

export interface SellOptions {
  /** Impuesto de venta, en porcentaje: aplica a las dos formas. */
  tax: number
  /** Comisión por publicar una orden, en porcentaje. */
  setup: number
  /** Ventaja mínima, en porcentaje, para que valga la pena esperar una orden. */
  premium: number
  /** Vacío: la mejor ciudad para cada recurso. */
  city: string
}

export interface Option { quote: Quote; total: number }
export interface Advice {
  id: string
  qty: number
  now?: Option
  order?: Option
  pick?: 'now' | 'order'
  reason: string
}

const best = (rows: PriceRow[], id: string, mode: 'sell' | 'buy', city: string) =>
  [...quotes(rows, id, mode, city ? [city] : undefined)].sort((a, b) => b.price - a.price)[0] as Quote | undefined

export function advise(id: string, qty: number, rows: PriceRow[], o: SellOptions, at = Date.now()): Advice {
  const option = (quote: Quote | undefined, discount: number): Option | undefined =>
    quote && { quote, total: Math.round(quote.price * qty * Math.max(0, 1 - discount / 100)) }
  const now = option(best(rows, id, 'sell', o.city), o.tax)
  const order = option(best(rows, id, 'buy', o.city), o.tax + o.setup)
  const base = { id, qty, now, order }

  if (!now && !order) return { ...base, reason: 'No hay precios para este recurso.' }
  if (!order) return { ...base, pick: 'now', reason: 'Solo hay dato para vender ya.' }
  if (!now) return { ...base, pick: 'order', reason: 'Nadie tiene orden de compra: solo queda publicar.' }
  if (order.total <= now.total * (1 + o.premium / 100))
    return { ...base, pick: 'now', reason: 'Esperar una orden no mejora lo suficiente.' }
  if (isStale(order.quote.date, at))
    return { ...base, pick: 'now', reason: 'La orden rendiría más, pero su precio tiene más de 24 h.' }
  const extra = Math.round((order.total / now.total - 1) * 100)
  const far = order.quote.price > now.quote.price * 1.5 ? ' Está muy por encima de lo que pagan hoy: puede tardar o no venderse.' : ''
  return { ...base, pick: 'order', reason: `Publicando ganas ${extra}% más, si se vende.${far}` }
}

/** Qué hacer en cada ciudad, de la que más plata mueve a la que menos. */
export function byCity(advice: Advice[]) {
  const map = new Map<string, { city: string; total: number; items: Advice[] }>()
  for (const a of advice) {
    const chosen = a.pick && a[a.pick]
    if (!chosen) continue
    const stop = map.get(chosen.quote.city) ?? { city: chosen.quote.city, total: 0, items: [] }
    stop.total += chosen.total
    stop.items.push(a)
    map.set(stop.city, stop)
  }
  return [...map.values()].sort((a, b) => b.total - a.total)
}
