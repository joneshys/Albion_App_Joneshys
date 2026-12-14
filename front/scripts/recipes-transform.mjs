const REFINED = /^T[2-8]_(PLANKS|STONEBLOCK|METALBAR|CLOTH|LEATHER)(_LEVEL[1-4])?$/
const RAW = /^T[1-8]_(WOOD|ROCK|ORE|FIBER|HIDE)(_LEVEL[1-4])?$/

/** La API de precios marca el encantamiento como ID_LEVELn@n. */
const priceKey = (id) => id.replace(/_LEVEL([1-4])$/, '_LEVEL$1@$1')

/** Recetas de refinado sin fichas de facción, indexadas por el material crudo. */
export function toRecipes(raw) {
  const out = {}
  for (const item of [raw?.items?.simpleitem ?? []].flat()) {
    if (!REFINED.test(item['@uniquename'] ?? '')) continue
    for (const variant of [item.craftingrequirements ?? []].flat()) {
      const parts = [variant.craftresource ?? []].flat()
      const material = parts.find((p) => RAW.test(p['@uniquename']))
      const previous = parts.find((p) => REFINED.test(p['@uniquename']))
      if (!material || parts.length !== (previous ? 2 : 1)) continue
      out[priceKey(material['@uniquename'])] = {
        out: priceKey(item['@uniquename']),
        outQty: Number(variant['@amountcrafted'] ?? 1),
        rawQty: Number(material['@count']),
        prev: previous ? priceKey(previous['@uniquename']) : null,
        prevQty: previous ? Number(previous['@count']) : 0,
        // Foco que gasta cada fabricación, sin especialización.
        ...(variant['@craftingfocus'] && { focus: Number(variant['@craftingfocus']) }),
      }
    }
  }
  return out
}
