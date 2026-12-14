import { CITIES, type PriceRow } from './prices'
import { isStale, maxEnchantOf, quotes, RESOURCES, type Quote, type ResourceKey } from './resources'

/** `place`: ciudad del banco donde está; sin valor, lo lleva el personaje. */
export interface Line { resource: ResourceKey; refined: boolean; tier: number; enchant: number; qty: number; place?: string }

const KEY = 'forja.inventory'
const ID = /^T([1-8])_([A-Z]+?)(?:_LEVEL([1-4])@\3)?$/
export const MAX_QTY = 9_999_999

export const minTier = (resource: ResourceKey, refined: boolean) =>
  !refined && ['wood', 'stone', 'hide'].includes(resource) ? 1 : 2

/** Identificador con el que la API de precios conoce la línea. */
export function lineId(l: Line) {
  const r = RESOURCES[l.resource]
  const base = `T${l.tier}_${l.refined ? r.refinedId : r.rawId}`
  return l.enchant ? `${base}_LEVEL${l.enchant}@${l.enchant}` : base
}

export const placeName = (place = '') => (place ? `Banco de ${place}` : 'Personaje')
/** Identifica una línea: el mismo recurso puede estar en varios sitios. */
export const lineKey = (l: Line) => `${l.place ?? ''}|${lineId(l)}`

export function makeLine(id: string, qty: number, place = ''): Line | null {
  const match = ID.exec(id)
  if (!match || !Number.isInteger(qty) || qty < 1 || qty > MAX_QTY) return null
  if (place && !CITIES.includes(place)) return null
  const tier = Number(match[1])
  const enchant = Number(match[3] ?? 0)
  for (const [resource, r] of Object.entries(RESOURCES) as [ResourceKey, (typeof RESOURCES)[ResourceKey]][]) {
    const refined = match[2] === r.refinedId
    if (!refined && match[2] !== r.rawId) continue
    if (tier < minTier(resource, refined) || (enchant && (tier < 4 || enchant > maxEnchantOf(resource, refined)))) return null
    return { resource, refined, tier, enchant, qty, ...(place && { place }) }
  }
  return null
}

/** Suma cantidades repetidas en un mismo sitio y ordena por recurso y nivel. */
export function merge(lines: Line[]): Line[] {
  const map = new Map<string, Line>()
  for (const l of lines) {
    const id = lineKey(l)
    map.set(id, { ...l, qty: Math.min(MAX_QTY, l.qty + (map.get(id)?.qty ?? 0)) })
  }
  const order = Object.keys(RESOURCES)
  return [...map.values()].sort(
    (a, b) =>
      order.indexOf(a.resource) - order.indexOf(b.resource) ||
      Number(a.refined) - Number(b.refined) || a.tier - b.tier || a.enchant - b.enchant ||
      (a.place ?? '').localeCompare(b.place ?? ''),
  )
}

/** Todo junto, sin importar dónde está. */
export const combine = (lines: Line[]) => merge(lines.map(({ place, ...l }) => l))

/** Valida un archivo importado: lista de { id, cantidad, lugar? }. */
export function parseInventory(json: string): Line[] {
  const data: unknown = JSON.parse(json)
  if (!Array.isArray(data) || data.length > 500) throw new Error('Se esperaba una lista de recursos')
  return merge(
    data.map((raw, i) => {
      const item = raw as { id?: unknown; cantidad?: unknown; lugar?: unknown } | null
      const place = item?.lugar ?? ''
      const line = item && typeof item.id === 'string' && typeof place === 'string' ? makeLine(item.id, item.cantidad as number, place) : null
      if (!line) throw new Error(`La línea ${i + 1} no es un recurso válido`)
      return line
    }),
  )
}

export const serialize = (lines: Line[]) => JSON.stringify(lines.map((l) => ({ id: lineId(l), cantidad: l.qty, ...(l.place && { lugar: l.place }) })), null, 1)

export function loadInventory(): Line[] {
  try {
    return parseInventory(localStorage.getItem(KEY) ?? '[]')
  } catch {
    return []
  }
}

export function saveInventory(lines: Line[]): boolean {
  try {
    localStorage.setItem(KEY, serialize(lines))
    return true
  } catch {
    return false
  }
}

/** 'now': vender a una orden de compra. 'order': precio de las órdenes de venta, como referencia. */
export function appraise(lines: Line[], rows: PriceRow[], how: 'now' | 'order', now = Date.now()) {
  const mode = how === 'now' ? 'sell' : 'buy'
  const detail = lines.map((line) => {
    const list = quotes(rows, lineId(line), mode)
    // En modo 'buy' la lista viene de menor a mayor: aquí interesa la que más paga.
    const best = [...list].sort((a, b) => b.price - a.price)[0] as Quote | undefined
    return { line, list, best, total: (best?.price ?? 0) * line.qty }
  })
  const split = detail.reduce((sum, d) => sum + d.total, 0)
  const cities = CITIES.map((city) => {
    let total = 0, found = 0, stale = 0
    for (const d of detail) {
      const q = d.list.find((x) => x.city === city)
      if (!q) continue
      total += q.price * d.line.qty
      found++
      if (isStale(q.date, now)) stale++
    }
    return { city, total, found, stale }
  })
    .filter((c) => c.found)
    .sort((a, b) => b.total - a.total || b.found - a.found)
  return { detail, split, cities }
}

export interface Amount { id: string; qty: number }

/** Descuenta lo vendido o gastado y suma lo producido. «first» dice de qué sitios sale primero. */
export function applyTrade(lines: Line[], spent: Amount[], first: string[], gained: (Amount & { place: string })[] = []): Line[] {
  const next = lines.map((l) => ({ ...l }))
  const rank = (l: Line) => (first.includes(l.place ?? '') ? first.indexOf(l.place ?? '') : first.length)
  for (const { id, qty } of spent) {
    let left = qty
    for (const line of next.filter((l) => lineId(l) === id).sort((a, b) => rank(a) - rank(b))) {
      const taken = Math.min(line.qty, left)
      line.qty -= taken
      left -= taken
    }
  }
  const added = gained.flatMap((g) => makeLine(g.id, g.qty, g.place) ?? [])
  return merge([...next.filter((l) => l.qty > 0), ...added])
}
