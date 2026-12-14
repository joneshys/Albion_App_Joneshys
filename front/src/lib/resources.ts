import { CITIES, type PriceRow } from './prices'

export const RESOURCES = {
  wood: { raw: 'Madera', refined: 'Tablas', rawId: 'WOOD', refinedId: 'PLANKS', minTier: 2, rawEnchant: 4, refinedEnchant: 4, color: '#c8935a' },
  stone: { raw: 'Piedra', refined: 'Bloques de piedra', rawId: 'ROCK', refinedId: 'STONEBLOCK', minTier: 2, rawEnchant: 3, refinedEnchant: 0, color: '#b9c0c9' },
  ore: { raw: 'Mineral', refined: 'Lingotes', rawId: 'ORE', refinedId: 'METALBAR', minTier: 2, rawEnchant: 4, refinedEnchant: 4, color: '#7fa6d9' },
  fiber: { raw: 'Fibra', refined: 'Tela', rawId: 'FIBER', refinedId: 'CLOTH', minTier: 2, rawEnchant: 4, refinedEnchant: 4, color: '#8fcf7a' },
  hide: { raw: 'Piel', refined: 'Cuero', rawId: 'HIDE', refinedId: 'LEATHER', minTier: 2, rawEnchant: 4, refinedEnchant: 4, color: '#e2a3a3' },
} as const
export type ResourceKey = keyof typeof RESOURCES

export const CITY_COLORS: Record<string, string> = {
  Bridgewatch: '#f0a04b', Caerleon: '#e0605f', 'Fort Sterling': '#e8ecf1', Lymhurst: '#7fcf6b',
  Martlock: '#5fa8f5', Thetford: '#b78bf0', Brecilien: '#f08ccf',
}

/** 'buy': lo que pagas por comprar ya. 'sell': lo que recibes por vender ya. */
export type Mode = 'buy' | 'sell'

export const maxEnchantOf = (key: ResourceKey, refined: boolean) =>
  RESOURCES[key][refined ? 'refinedEnchant' : 'rawEnchant']

export function variants(key: ResourceKey, refined: boolean, enchant: number) {
  const r = RESOURCES[key]
  const first = enchant ? 4 : r.minTier
  return Array.from({ length: 9 - first }, (_, i) => {
    const tier = first + i
    const base = `T${tier}_${refined ? r.refinedId : r.rawId}`
    const id = enchant ? `${base}_LEVEL${enchant}` : base
    return { tier, id, key: enchant ? `${id}@${enchant}` : id }
  })
}

export interface Quote { city: string; price: number; date: string }

/** Cotizaciones de un ítem, de la más conveniente a la menos. */
export function quotes(rows: PriceRow[], itemId: string, mode: Mode, cities: readonly string[] = CITIES): Quote[] {
  return rows
    .filter((r) => r.item_id === itemId && cities.includes(r.city))
    .map((r) => ({
      city: r.city,
      price: (mode === 'buy' ? r.sell_price_min : r.buy_price_max) ?? 0,
      date: (mode === 'buy' ? r.sell_price_min_date : r.buy_price_max_date) ?? '',
    }))
    .filter((q) => q.price > 0)
    .sort((a, b) => (mode === 'buy' ? a.price - b.price : b.price - a.price))
}

export const isStale = (date: string, now = Date.now()) => now - Date.parse(`${date}Z`) > 24 * 3_600_000
