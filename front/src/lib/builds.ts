import { maxEnchant } from './catalog'
import { ACTIVITIES, SLOT_LABELS, type Build, type Item, type Piece, type Slot } from './types'

const KEY = 'forja.builds'
const ITEM_ID = /^T[1-8]_[A-Z0-9_]{1,80}$/

export const pieceKey = (p: Piece) => (p.enchant ? `${p.id}@${p.enchant}` : p.id)

export const iconUrl = (p: Piece) =>
  `https://render.albiononline.com/v1/item/${encodeURIComponent(pieceKey(p))}.png?size=64`

export const newBuild = (): Build => ({
  id: crypto.randomUUID(), name: '', activity: 'solo', notes: '', slots: {},
})

export function equip(build: Build, item: Item, catalog: Map<string, Item>): Build {
  const enchant = Math.min(build.slots[item.slot]?.enchant ?? 0, maxEnchant(item))
  const slots = { ...build.slots, [item.slot]: { id: item.id, enchant } }
  if (item.slot === 'main' && item.twoHand) delete slots.off
  if (item.slot === 'off' && slots.main && catalog.get(slots.main.id)?.twoHand) delete slots.off
  return { ...build, slots }
}

/** Valida datos no confiables (archivo importado o almacenamiento). */
export function parseBuilds(json: string): Build[] {
  const data: unknown = JSON.parse(json)
  if (!Array.isArray(data) || data.length > 500) throw new Error('Se esperaba una lista de builds')
  return data.map((raw, index) => {
    const bad = () => new Error(`La build ${index + 1} no es válida`)
    const b = raw as Partial<Build> | null
    if (!b || typeof b.id !== 'string' || typeof b.name !== 'string' || typeof b.notes !== 'string') throw bad()
    if (!Object.hasOwn(ACTIVITIES, String(b.activity)) || !b.slots || typeof b.slots !== 'object') throw bad()
    const slots: Build['slots'] = {}
    for (const [slot, piece] of Object.entries(b.slots)) {
      if (!Object.hasOwn(SLOT_LABELS, slot) || !piece || !ITEM_ID.test(piece.id)) throw bad()
      if (!Number.isInteger(piece.enchant) || piece.enchant < 0 || piece.enchant > 4) throw bad()
      slots[slot as Slot] = { id: piece.id, enchant: piece.enchant }
    }
    return {
      id: b.id.slice(0, 64), name: b.name.slice(0, 80), notes: b.notes.slice(0, 2000),
      activity: b.activity!, slots,
    }
  })
}

export function loadBuilds(): Build[] {
  try {
    return parseBuilds(localStorage.getItem(KEY) ?? '[]')
  } catch {
    return []
  }
}

/** Devuelve false si el navegador no permite guardar. */
export function saveBuilds(builds: Build[]): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(builds))
    return true
  } catch {
    return false
  }
}

export function upsert(builds: Build[], incoming: Build[]): Build[] {
  const byId = new Map(builds.map((b) => [b.id, b]))
  for (const b of incoming) byId.set(b.id, b)
  return [...byId.values()]
}

const plain = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()

/** Todas las palabras buscadas, en cualquier orden y sin importar tildes. */
export const matches = (text: string, query: string) =>
  plain(query).split(/\s+/).every((word) => plain(text).includes(word))

export function filterBuilds(builds: Build[], activity: string, query: string, catalog: Map<string, Item>) {
  return builds.filter(
    (b) =>
      (!activity || b.activity === activity) &&
      matches([b.name, ...Object.values(b.slots).map((p) => catalog.get(p.id)?.name ?? '')].join(' '), query),
  )
}
