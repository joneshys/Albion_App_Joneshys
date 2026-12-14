import type { PriceRow } from './prices'
import { isStale } from './resources'
import { advise } from './sellplan'
import { SAFE_CITIES } from './zones'

export type Action = 'now' | 'order'

export interface Move {
  id: string
  qty: number
  action?: Action
  /** Lo que queda en plata con esa jugada, ya descontado todo. */
  total: number
  /** Lo que daría venderlo ya, sin pensar, en la misma ciudad. */
  base: number
  price?: number
}

export interface StrategyOptions {
  tax: number
  setup: number
  now?: number
}

/** Ventaja mínima para recomendar esperar una orden. */
const ORDER_EDGE = 1.1
/** Cada ciudad de más en la ruta debe aportar al menos esta parte de lo que daría un solo viaje. */
const STOP_COST = 0.03
/** Un precio por debajo de esta parte de lo habitual es una oferta de saldo. */
const LOWBALL = 0.3

/** Un precio de más de un día no sirve para decidir: se borra antes de calcular. */
export const freshOnly = (rows: PriceRow[], now = Date.now()): PriceRow[] =>
  rows.map((r) => ({
    ...r,
    buy_price_max: isStale(r.buy_price_max_date ?? '', now) ? 0 : r.buy_price_max,
    sell_price_min: isStale(r.sell_price_min_date, now) ? 0 : r.sell_price_min,
  }))

/** La mejor forma de vender un recurso en una ciudad. */
export function bestMove(id: string, qty: number, rows: PriceRow[], city: string, o: StrategyOptions): Move {
  const sale = advise(id, qty, rows, { tax: o.tax, setup: o.setup, premium: 0, city }, o.now)
  const base = sale.now?.total ?? 0
  const move: Move = { id, qty, base, total: base, action: sale.now ? 'now' : undefined, price: sale.now?.quote.price }
  if (sale.order && sale.order.total > move.total * ORDER_EDGE)
    Object.assign(move, { action: 'order', total: sale.order.total, price: sale.order.quote.price })
  return discard(move, rows)
}

/** Mejor no vender que regalar: compara el precio con la mediana de todas las ciudades. */
function discard(move: Move, rows: PriceRow[]): Move {
  if (!move.action) return move
  const prices = rows
    .filter((r) => r.item_id === move.id)
    .flatMap((r) => [r.buy_price_max ?? 0, r.sell_price_min])
    .filter((p) => p > 0)
    .sort((a, b) => a - b)
  const usual = prices[Math.floor(prices.length / 2)] ?? 0
  return move.price! < usual * LOWBALL ? { id: move.id, qty: move.qty, base: 0, total: 0 } : move
}

/** Qué ciudades visitar: las que más dejan una vez descontado el coste de cada parada. */
function route<T extends { city: string; moves: Move[]; total: number }>(cities: T[], single: T): T[] {
  let chosen = [single]
  let score = single.total
  for (let mask = 1; mask < 1 << cities.length; mask++) {
    const set = cities.filter((_, i) => mask & (1 << i))
    const money = single.moves.reduce((sum, _, i) => sum + Math.max(...set.map((c) => c.moves[i].total)), 0)
    const value = money - (set.length - 1) * single.total * STOP_COST
    if (value > score) [chosen, score] = [set, value]
  }
  return chosen
}

export interface Item { id: string; qty: number }

/**
 * Un solo viaje a la ciudad real donde todo junto deja más. `split` dice cuánto se
 * sacaría yendo, con cada recurso, a su mejor ciudad.
 */
export function strategy(items: Item[], rows: PriceRow[], o: StrategyOptions) {
  const usable = freshOnly(rows, o.now)
  const cities = SAFE_CITIES.map((city) => {
    const moves = items.map((i) => bestMove(i.id, i.qty, usable, city, o))
    return { city, moves, total: moves.reduce((sum, m) => sum + m.total, 0), base: moves.reduce((sum, m) => sum + m.base, 0) }
  })
  const best = cities.reduce((a, b) => (b.total > a.total ? b : a))
  // Cada recurso, a la ciudad de la ruta donde más deja; en empate, a la principal.
  const visit = route(cities, best)
  const byCity = new Map<string, Move[]>()
  best.moves.forEach((main, i) => {
    const stop = visit.reduce((a, b) => (b.moves[i].total > a.moves[i].total ? b : a), visit.includes(best) ? best : visit[0])
    const move = stop.moves[i]
    const city = move.action ? stop.city : ''
    byCity.set(city, [...(byCity.get(city) ?? []), city ? move : main])
  })
  const stops = [...byCity]
    .filter(([city]) => city)
    .map(([city, moves]) => ({ city, moves, total: moves.reduce((sum, m) => sum + m.total, 0) }))
    .sort((a, b) => b.total - a.total)
  // Sin venta en la ruta no es lo mismo que sin precio: se dice dónde sí se vendería.
  const elsewhere: (Move & { city: string })[] = []
  const unpriced = (byCity.get('') ?? []).filter((m) => {
    const i = best.moves.findIndex((x) => x.id === m.id)
    const top = cities.reduce((a, b) => (b.moves[i].total > a.moves[i].total ? b : a))
    if (top.moves[i].action) elsewhere.push({ ...top.moves[i], city: top.city })
    return !top.moves[i].action
  })
  return { ...best, stops, unpriced, elsewhere, split: stops.reduce((sum, s) => sum + s.total, 0) }
}
