import type { Line } from './inventory'
import { lineId } from './inventory'

export interface Zone {
  name: string
  /** 0 azul, 1 amarilla, 2 roja. */
  color: number
  biome: string
  /** Nodos por «RECURSO nivel», los propios del bioma. */
  nodes: Record<string, number>
  /** Nodos que este mapa tiene además. */
  extra: Record<string, number>
  enchanted: Record<string, number>
  /** Mapas hasta cada ciudad sin pisar un color peor. */
  far: Record<string, number>
}

export interface Spot { zone: Zone; nodes: number; rich: boolean; enchanted?: number; maps?: number }

export const COLORS = [
  { tag: 'Azul', css: 'blue', rule: 'sin PvP' },
  { tag: 'Amarilla', css: 'yellow', rule: 'te pueden tumbar; no pierdes la carga' },
  { tag: 'Roja', css: 'red', rule: 'puedes perder todo lo que llevas' },
]

/** Las mejores zonas de un recurso por color: primero muchos nodos, luego cerca. */
export function spots(zones: Zone[], id: string, from: string, limit = 3): Spot[][] {
  const [, tier, raw, level] = /^T(\d)_([A-Z]+?)(?:_LEVEL(\d)@\d)?$/.exec(id)!
  const key = `${raw}${tier}`
  return COLORS.map((_, color) =>
    zones
      .filter((z) => z.color === color)
      .map((zone) => ({
        zone,
        nodes: (zone.nodes[key] ?? 0) + (zone.extra[key] ?? 0),
        rich: !!zone.extra[key],
        enchanted: level ? zone.enchanted[tier] : undefined,
        maps: zone.far[from],
      }))
      .filter((s) => s.nodes > 0)
      // Para un encantado manda la probabilidad de que salga; la distancia pesa frente a los nodos.
      .sort((a, b) => score(b) - score(a) || a.zone.name.localeCompare(b.zone.name))
      .slice(0, limit),
  )
}
const score = (s: Spot) => (s.nodes * (s.enchanted ?? 1)) / (1 + (s.maps ?? 30) / 10)

/** Los crudos que se tienen, de mayor a menor precio por unidad. */
export function farmable(lines: Line[], price: (id: string) => number) {
  const qty = new Map<string, number>()
  for (const l of lines) if (!l.refined) qty.set(lineId(l), (qty.get(lineId(l)) ?? 0) + l.qty)
  return [...qty].map(([id, have]) => ({ id, have, price: price(id) })).sort((a, b) => b.price - a.price || a.id.localeCompare(b.id))
}
