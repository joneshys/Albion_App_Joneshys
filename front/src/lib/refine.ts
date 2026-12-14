import type { PriceRow } from './prices'
import { quotes, type Quote } from './resources'

export interface Recipe { out: string; outQty: number; rawQty: number; prev: string | null; prevQty: number; focus?: number }

export interface Options {
  /** Porcentaje de materiales que devuelve el refinado. */
  returnRate: number
  /** Impuesto de venta, en porcentaje. */
  tax: number
  /** Coste de la estación por fabricación. */
  fee: number
  how: 'now' | 'order'
  /** Vacío: la mejor ciudad para cada operación. */
  city: string
  /** Fabricaciones con concentración (las que alcance) y su devolución. */
  focused?: { crafts: number; returnRate: number }
}

export interface Plan {
  rawSale: Quote; refinedSale?: Quote; prevBuy?: Quote
  crafts: number; focused: number; output: number; prevNeeded: number; leftover: number
  sellRaw: number; refine?: number; gain?: number
  missing: string[]
}

export function planRefine(raw: string, qty: number, recipe: Recipe, rows: PriceRow[], o: Options): Plan | null {
  const where = o.city ? [o.city] : undefined
  const sale = (id: string) =>
    [...quotes(rows, id, o.how === 'now' ? 'sell' : 'buy', where)].sort((a, b) => b.price - a.price)[0] as Quote | undefined
  // Publicando, si el crudo no tiene precio de orden, se compara contra venderlo ya.
  const rawSale = sale(raw) ?? (o.how === 'order' ? quotes(rows, raw, 'sell', where)[0] : undefined)
  if (!rawSale) return null

  const kept = (rate: number) => 1 - Math.min(Math.max(rate, 0), 90) / 100
  const keep = kept(o.returnRate)
  const keepFocus = kept(o.focused?.returnRate ?? o.returnRate)
  const net = 1 - Math.min(Math.max(o.tax, 0), 100) / 100
  // Primero las fabricaciones con foco y, con el crudo que sobre, las normales.
  const focused = Math.min(o.focused?.crafts ?? 0, Math.floor(qty / (recipe.rawQty * keepFocus) + 1e-9))
  const usedByFocus = focused * recipe.rawQty * keepFocus
  const normal = Math.floor(Math.max(0, qty - usedByFocus) / (recipe.rawQty * keep) + 1e-9)
  const crafts = focused + normal
  const leftover = Math.max(0, qty - Math.ceil(usedByFocus + normal * recipe.rawQty * keep - 1e-9))
  const output = crafts * recipe.outQty
  const prevNeeded = Math.ceil(focused * recipe.prevQty * keepFocus + normal * recipe.prevQty * keep - 1e-9)

  const refinedSale = sale(recipe.out)
  const prevBuy = recipe.prev ? quotes(rows, recipe.prev, 'buy', where)[0] : undefined
  const missing: string[] = []
  if (!refinedSale) missing.push('precio del refinado')
  if (recipe.prev && !prevBuy) missing.push('precio del refinado anterior')

  const sellRaw = Math.round(qty * rawSale.price * net)
  const plan: Plan = { rawSale, refinedSale, prevBuy, crafts, focused, output, prevNeeded, leftover, sellRaw, missing }
  if (missing.length || !crafts) return plan
  plan.refine = Math.round(
    output * refinedSale!.price * net + leftover * rawSale.price * net -
      prevNeeded * (prevBuy?.price ?? 0) - crafts * Math.max(o.fee, 0),
  )
  plan.gain = plan.refine - sellRaw
  return plan
}
