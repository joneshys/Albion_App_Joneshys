// Dónde farmear: zonas reales, sus recursos, encantados y distancia a cada ciudad.
import { writeFile } from 'node:fs/promises'

const BASE = 'https://raw.githubusercontent.com/ao-data/ao-bin-dumps/master'
const get = async (path) => {
  const response = await fetch(`${BASE}/${path}`)
  if (!response.ok) throw new Error(`No se pudo descargar ${path}: HTTP ${response.status}`)
  return response.json()
}
const list = (x) => (Array.isArray(x) ? x : x ? [x] : [])
const CITIES = { Bridgewatch: '2000', 'Fort Sterling': '4000', Lymhurst: '1000', Martlock: '3004', Thetford: '0000' }
const COLOR = { SAFEAREA: 0, OPENPVP_YELLOW: 1, OPENPVP_RED: 2 }
const BIOME = { FR: ['FR', 'bosque'], HL: ['HL', 'tierras altas'], MN: ['MT', 'montaña'], ST: ['ST', 'estepa'], SW: ['SW', 'pantano'] }
const OPEN = /^(SAFEAREA|OPENPVP_YELLOW|OPENPVP_RED|PLAYERCITY_SAFEAREA|PLAYERCITY_BLACK_ROYAL$|STARTINGCITY|PASSAGE_SAFE|PASSAGE_YELLOW|PASSAGE_RED)/

const [world, presets, rare] = await Promise.all(
  ['cluster/world.json', 'resourcedistpresets.json', 'rareresourcedistribution.json'].map(get),
)
const maps = new Map(world.world.clusters.cluster.filter((c) => c['@enabled'] === 'true' && OPEN.test(c['@type'])).map((c) => [c['@id'], c]))
const level = (id) => {
  const type = maps.get(id)['@type']
  return type.includes('YELLOW') ? 1 : type.startsWith('OPENPVP_RED') || type.startsWith('PASSAGE_RED') ? 2 : 0
}
/** Mapas de distancia desde una ciudad sin pisar un color peor que «max». */
function distances(from, max) {
  const seen = new Map([[from, 0]])
  for (const queue = [from]; queue.length; ) {
    const at = queue.shift()
    for (const exit of list(maps.get(at).exits?.exit)) {
      const id = exit['@targetid'].split('@').pop()
      if (seen.has(id) || !maps.has(id) || level(id) > max) continue
      seen.set(id, seen.get(at) + 1)
      queue.push(id)
    }
  }
  return seen
}
const reach = Object.entries(CITIES).map(([city, id]) => [city, [0, 1, 2].map((max) => distances(id, max))])

const preset = new Map(presets.presets.preset.map((p) => [p['@name'], p]))
const distribution = new Map(list(rare.RareResourceDistributions.RareResourceDistribution).map((d) => [d['@name'], list(d.Tier)]))
/** Probabilidad (%) de que un nodo salga encantado, por nivel. */
function enchanted(name) {
  const tiers = distribution.get(name) ?? distribution.get('DEFAULT')
  return Object.fromEntries([4, 5, 6, 7, 8].map((t) => {
    const entry = tiers.find((x) => Number(x['@value']) === t) ?? tiers.find((x) => !x['@value']) ?? distribution.get('DEFAULT')[0]
    const weights = list(entry.RareState).map((s) => Number(s['@weight']))
    return [t, Math.round((1 - weights[0] / weights.reduce((a, b) => a + b, 0)) * 100)]
  }))
}

const zones = []
for (const [id, map] of maps) {
  const found = /_WRL_([A-Z]{2})_.*?_T(\d)_.*ROY/.exec(map['@file'])
  const color = COLOR[map['@type']]
  if (!found || color === undefined || !BIOME[found[1]]) continue
  const [code, biome] = BIOME[found[1]]
  const base = preset.get(`T${found[2]}_${code}_ROY_WLD`)
  if (!base) continue
  // Cantidad de nodos por «RECURSO nivel»: los del bioma más los propios del mapa.
  const nodes = {}
  const extra = {}
  for (const layer of ['high', 'medium', 'low'])
    for (const [name, value] of Object.entries(base[layer] || {}))
      if (['wood', 'rock', 'ore', 'fiber', 'hide'].includes(name))
        for (const v of list(value)) nodes[`${name.toUpperCase()}${v['@tier']}`] = Number(v['@amount'])
  for (const r of list(map.distribution?.resource))
    if (Number(r['@tier']) > 1) extra[`${r['@name']}${r['@tier']}`] = Number(r['@count'])
  const far = Object.fromEntries(reach.map(([city, byMax]) => [city, byMax[color].get(id)]).filter(([, d]) => d !== undefined))
  zones.push({ name: map['@displayname'], color, biome, nodes, extra, enchanted: enchanted(map['@rareresourcedistribution']), far })
}
if (zones.length < 50) throw new Error(`Solo salieron ${zones.length} zonas: revisa el formato de la fuente`)
await writeFile(new URL('../public/farm.json', import.meta.url), JSON.stringify(zones))
console.log(`Zonas de farmeo: ${zones.length}, con nodos extra: ${zones.filter((z) => Object.keys(z.extra).length).length}`)
