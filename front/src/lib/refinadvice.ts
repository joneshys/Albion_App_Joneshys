import type { PriceRow } from './prices'
import { planRefine, type Plan, type Recipe } from './refine'
import type { ResourceKey } from './resources'
import { advise } from './sellplan'
import { freshOnly, type Item } from './strategy'
import { SAFE_CITIES } from './zones'

/** Ciudad con bono de refinado para cada recurso (craftingmodifiers.json del juego). */
export const REFINE_CITY: Record<ResourceKey, string> = {
  wood: 'Fort Sterling', ore: 'Thetford', fiber: 'Lymhurst', hide: 'Martlock', stone: 'Bridgewatch',
}
const RAW: Record<string, ResourceKey> = { WOOD: 'wood', ORE: 'ore', FIBER: 'fiber', HIDE: 'hide', ROCK: 'stone' }
export const resourceOf = (rawId: string) => RAW[/^T\d_([A-Z]+)/.exec(rawId)?.[1] ?? '']

/** Bono de producción 18 % en ciudad y 40 % más en la especializada; la concentración suma 59 %. */
export function returnRate(rawId: string, city: string, focus = false): number {
  const bonus = 0.18 + (!city || city === REFINE_CITY[resourceOf(rawId)] ? 0.4 : 0) + (focus ? 0.59 : 0)
  return Math.round((1 - 1 / (1 + bonus)) * 1000) / 10
}

const ORDER_EDGE = 1.1
const REFINE_EDGE = 1.05

export interface RefineTip {
  id: string
  qty: number
  recipe: Recipe
  /** Dónde refinar. */
  city: string
  worth: boolean
  how: 'now' | 'order'
  plan: Plan
  /** Lo que daría vender el crudo tal cual. */
  raw: number
  /** Del refinado anterior: cuánto sale de tu inventario, cuánto de lo que acabas de refinar y cuánto se compra. */
  use: number
  made: number
  buy: number
  /** De lo que produce, cuánto se guarda para el nivel siguiente en vez de venderse. */
  keep: number
  /** Fabricaciones con concentración, foco que gastan y plata de más que dan. */
  focused: number
  spent: number
  focusGain: number
  /** Plata que entra al vender el refinado y lo que sobre, pagando lo que haya que comprar. */
  money: number
  gain: number
}

/** Qué refinar de lo que tienes, comparado con venderlo crudo en la mejor ciudad real. */
export function refineAdvice(
  items: Item[], recipes: Record<string, Recipe>, rows: PriceRow[],
  o: { tax: number; setup: number; fee: number; focus: number; now?: number },
): RefineTip[] {
  const usable = freshOnly(rows, o.now).filter((r) => SAFE_CITIES.includes(r.city))
  const stock = new Map(items.map((i) => [i.id, i.qty]))
  // Lo refinado en un nivel alimenta el siguiente.
  const made = new Map<string, RefineTip>()
  /** Lo que da refinar un recurso usando concentración en `focused` fabricaciones. */
  function evaluate(i: Item, recipe: Recipe, focused: number) {
    const city = REFINE_CITY[resourceOf(i.id)]
    const sale = advise(i.id, i.qty, usable, { tax: o.tax, setup: o.setup, premium: (ORDER_EDGE - 1) * 100, city: '' }, o.now)
    const raw = sale.pick ? sale[sale.pick]!.total : 0
    // El material anterior se compra donde se refina, si allí se vende.
    const here = usable.some((r) => r.item_id === recipe.prev && r.city === city && r.sell_price_min > 0)
    const market = here ? usable.filter((r) => r.item_id !== recipe.prev || r.city === city) : usable

    const options = (['now', 'order'] as const).flatMap((how) => {
      const plan = planRefine(i.id, i.qty, recipe, market, {
        returnRate: returnRate(i.id, city), fee: o.fee, how, city: '', tax: o.tax + (how === 'order' ? o.setup : 0),
        focused: { crafts: focused, returnRate: returnRate(i.id, city, true) },
      })
      return plan?.refine === undefined ? [] : [{ how, plan, value: plan.refine }]
    })
    if (!options.length) return undefined
    const [now, order] = [options.find((x) => x.how === 'now'), options.find((x) => x.how === 'order')]
    const pick = order && (!now || order.value > now.value * ORDER_EDGE) ? order : now!
    const worth = pick.value > 0 && pick.value > raw * (pick.how === 'order' ? ORDER_EDGE : REFINE_EDGE)
    return { ...pick, city, raw, worth }
  }

  const without = (i: Item, recipe: Recipe) => {
    const plain = evaluate(i, recipe, 0)!
    return plain.worth ? plain.value : plain.raw
  }

  // Primero los niveles bajos: es el orden en que se refina en el juego.
  const ordered = [...items].sort((a, b) => a.id.localeCompare(b.id))

  // El foco va primero donde cada punto deja más plata.
  const candidates = ordered.flatMap((i) => {
    const recipe = recipes[i.id]
    if (!recipe?.focus) return []
    const full = evaluate(i, recipe, Number.MAX_SAFE_INTEGER)
    if (!full?.worth || !full.plan.focused) return []
    const value = (full.value - evaluate(i, recipe, 0)!.value) / (full.plan.focused * recipe.focus)
    return value > 0 ? [{ i, recipe, value, most: full.plan.focused }] : []
  })
  const spend = new Map<string, number>()
  let left = o.focus
  for (const c of candidates.sort((a, b) => b.value - a.value)) {
    const crafts = Math.min(c.most, Math.floor(left / c.recipe.focus!))
    if (crafts <= 0 || !evaluate(c.i, c.recipe, crafts)!.worth) continue
    spend.set(c.i.id, crafts)
    left -= crafts * c.recipe.focus!
  }

  return ordered.flatMap((i) => {
    const recipe = recipes[i.id]
    if (!recipe) return []
    const result = evaluate(i, recipe, spend.get(i.id) ?? 0)
    if (!result) return []
    const { city, raw, worth, ...pick } = result
    const focused = pick.plan.focused
    const need = worth ? pick.plan.prevNeeded : 0
    const own = recipe.prev ? (stock.get(recipe.prev) ?? 0) : 0
    const use = Math.min(own, need)
    if (use) stock.set(recipe.prev!, own - use)
    const lower = recipe.prev ? made.get(recipe.prev) : undefined
    const fed = lower ? Math.min(lower.plan.output - lower.keep, need - use) : 0
    const price = pick.plan.prevBuy?.price ?? 0

    const tip: RefineTip = {
      id: i.id, qty: i.qty, recipe, city, worth, how: pick.how, plan: pick.plan, raw,
      focused, spent: focused * (recipe.focus ?? 0),
      // Frente a lo que harías sin foco: refinar igual, o vender el crudo si así no convenía.
      focusGain: focused ? pick.value - without(i, recipe) : 0,
      use, made: fed, buy: pick.plan.prevNeeded - use - fed, keep: 0,
      // El plan descuenta todo el material anterior; el que no se compra no se paga.
      money: pick.value + (use + fed) * price,
      gain: pick.value - raw,
    }
    if (fed) {
      // Lo que se guarda no se vende: sale de la plata del nivel anterior.
      const net = lower!.plan.refinedSale!.price * (1 - (o.tax + (lower!.how === 'order' ? o.setup : 0)) / 100)
      lower!.keep += fed
      lower!.money -= Math.round(fed * net)
      tip.gain += Math.round(fed * (price - net))
    }
    if (worth) made.set(recipe.out, tip)
    return [tip]
  })
}
