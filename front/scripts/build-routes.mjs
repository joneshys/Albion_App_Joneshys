// Calcula las rutas segura y rápida entre las ciudades reales y Caerleon con el mapa del juego.
import { writeFile } from 'node:fs/promises'

const SOURCE = 'https://raw.githubusercontent.com/ao-data/ao-bin-dumps/master/cluster/world.json'
const CITIES = { Bridgewatch: '2000', 'Fort Sterling': '4000', Lymhurst: '1000', Martlock: '3004', Thetford: '0000', Caerleon: '3003' }
const OPEN = /^(SAFEAREA|OPENPVP_YELLOW|OPENPVP_RED|PLAYERCITY_SAFEAREA|PLAYERCITY_BLACK_ROYAL$|STARTINGCITY|PASSAGE_SAFE|PASSAGE_YELLOW|PASSAGE_RED)/

const world = (await (await fetch(SOURCE)).json()).world.clusters.cluster
const list = (x) => (Array.isArray(x) ? x : x ? [x] : [])
const maps = new Map(world.filter((c) => c['@enabled'] === 'true' && OPEN.test(c['@type'])).map((c) => [c['@id'], c]))
// 0 azul o ciudad, 1 amarillo, 2 rojo.
const level = (id) => {
  const type = maps.get(id)['@type']
  return type.includes('YELLOW') ? 1 : type.startsWith('OPENPVP_RED') || type.startsWith('PASSAGE_RED') ? 2 : 0
}
const next = (id) => list(maps.get(id).exits?.exit).map((e) => e['@targetid'].split('@').pop()).filter((t) => maps.has(t))

/** Camino de menor coste sin superar el color indicado. */
function path(from, to, max, cost) {
  const best = new Map([[from, 0]])
  const queue = [{ total: 0, path: [from] }]
  while (queue.length) {
    queue.sort((a, b) => a.total - b.total)
    const { total, path: done } = queue.shift()
    const last = done.at(-1)
    if (last === to) return done.map((id) => [maps.get(id)['@displayname'], level(id)])
    for (const id of next(last)) {
      if (level(id) > max) continue
      const sum = total + cost(level(id))
      if (sum < (best.get(id) ?? Infinity)) {
        best.set(id, sum)
        queue.push({ total: sum, path: [...done, id] })
      }
    }
  }
  throw new Error(`Sin ruta de ${from} a ${to}`)
}

const names = Object.keys(CITIES)
const routes = {}
for (const [i, a] of names.entries())
  for (const b of names.slice(i + 1)) {
    const [from, to] = [CITIES[a], CITIES[b]]
    // Menos mapas; a igualdad, menos peligrosos.
    const short = (l) => 1000 + l
    routes[[a, b].sort().join('|')] =
      a === 'Caerleon' || b === 'Caerleon'
        ? // A Caerleon la segura es la que pisa menos mapas rojos.
          { safe: path(from, to, 2, (l) => (l === 2 ? 1_000_000 : 0) + 1000 + l), fast: path(from, to, 2, short) }
        : { safe: path(from, to, 0, short), fast: path(from, to, 1, short) }
    // El recorrido se guarda desde la ciudad que va primero por orden alfabético.
    if (a > b) for (const key of ['safe', 'fast']) routes[`${b}|${a}`][key].reverse()
  }

await writeFile(new URL('../src/lib/routes-data.ts', import.meta.url),
  `// Generado por «npm run routes». Cada mapa: [nombre, 0 azul, 1 amarillo, 2 rojo].\nexport const ROUTES: Record<string, { safe: [string, number][]; fast: [string, number][] }> = ${JSON.stringify(routes)}\n`)
for (const [pair, r] of Object.entries(routes))
  console.log(pair, ...['safe', 'fast'].map((k) => `${k} ${r[k].length - 1} (${r[k].filter((m) => m[1] === 2).length} rojos, ${r[k].filter((m) => m[1] === 1).length} amarillos)`))
