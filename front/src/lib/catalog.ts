import type { Item, Slot } from './types'

/** Un modelo de ítem con sus niveles. */
export interface Family { key: string; name: string; cat: string; slot: Slot; items: Item[] }

const consumable = (slot: Slot) => slot === 'potion' || slot === 'food'
const TIER_SUFFIX = / del (principiante|novato|obrero|iniciado|experto|gran maestro|maestro|anciano)$/i

/** Comida y poción cambian de nombre según el nivel, así que cada una va aparte. */
export const familyKey = (item: Item) => (consumable(item.slot) ? item.id : item.id.replace(/^T\d_/, ''))

export function toFamilies(items: Item[]): Family[] {
  const map = new Map<string, Family>()
  for (const item of items) {
    const key = familyKey(item)
    const family = map.get(key)
    if (family) family.items.push(item)
    else map.set(key, { key, name: item.name.replace(TIER_SUFFIX, ''), cat: item.cat ?? '', slot: item.slot, items: [item] })
  }
  for (const f of map.values()) f.items.sort((a, b) => a.tier - b.tier)
  return [...map.values()].sort((a, b) => a.name.localeCompare(b.name, 'es') || a.items[0].tier - b.items[0].tier)
}

/** El ítem del nivel pedido o, si no existe, el del nivel más cercano. */
export const atTier = (family: Family, tier: number) =>
  family.items.reduce((best, i) => (Math.abs(i.tier - tier) < Math.abs(best.tier - tier) ? i : best))

export const maxEnchant = (item: Item) => (consumable(item.slot) ? 3 : item.tier >= 4 ? 4 : 0)

const LABELS: Record<string, string> = {
  arcanestaff: 'Bastón arcano', axe: 'Hacha', bow: 'Arco', crossbow: 'Ballesta', cursestaff: 'Bastón maldito',
  dagger: 'Daga', firestaff: 'Bastón de fuego', froststaff: 'Bastón de escarcha', hammer: 'Martillo',
  holystaff: 'Bastón sagrado', knuckles: 'Guantes de guerra', mace: 'Maza', naturestaff: 'Bastón de naturaleza',
  quarterstaff: 'Vara', shapeshifterstaff: 'Bastón cambiaformas', spear: 'Lanza', sword: 'Espada',
  cloth_helmet: 'Tela', leather_helmet: 'Cuero', plate_helmet: 'Placas', cloth_armor: 'Tela', leather_armor: 'Cuero',
  plate_armor: 'Placas', cloth_shoes: 'Tela', leather_shoes: 'Cuero', plate_shoes: 'Placas',
  booktype: 'Libro', shieldtype: 'Escudo', torchtype: 'Antorcha', capes: 'Básica', other: 'Otros',
  fiber: 'Recolector de fibra', fish: 'Pescador', hide: 'Desollador', ore: 'Minero', rock: 'Cantero', wood: 'Leñador',
}

export function categoryLabel(cat: string): string {
  const key = cat.replace('accessoires_capes_', '')
  return LABELS[key] ?? key.charAt(0).toUpperCase() + key.slice(1)
}
