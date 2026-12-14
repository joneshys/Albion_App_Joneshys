const SLOTS = {
  MAIN: 'main', '2H': 'main', OFF: 'off', HEAD: 'head', ARMOR: 'armor',
  SHOES: 'shoes', CAPE: 'cape', CAPEITEM: 'cape', POTION: 'potion', MEAL: 'food',
}

/** Reduce el volcado de ítems a lo que usa el editor. */
export function toCatalog(items, raw) {
  const categories = new Map()
  for (const group of Object.values(raw?.items ?? {})) {
    for (const entry of [group].flat()) {
      if (entry?.['@uniquename']) categories.set(entry['@uniquename'], entry['@shopsubcategory1'] ?? '')
    }
  }
  const out = []
  for (const item of items) {
    const id = item.UniqueName ?? ''
    const match = /^T([1-8])_([A-Z0-9]+)(_[A-Z0-9_]+)?$/.exec(id)
    if (!match) continue
    const slot = SLOTS[match[2]]
    const names = item.LocalizedNames
    if (!slot || !names || /_(TOOL|NONTRADABLE|PROTOTYPE|TEST|SKIN)(_|$)/.test(id)) continue
    const name = names['ES-ES'] || names['EN-US']
    if (!name) continue
    out.push({ id, slot, tier: Number(match[1]), name, twoHand: match[2] === '2H', cat: categories.get(id) ?? '' })
  }
  return out.sort((a, b) => a.name.localeCompare(b.name, 'es') || a.tier - b.tier)
}
