import { ROUTES } from './routes-data'

/** Riesgo de cada mercado. Origen de los datos: docs/adr/ADR-002. */
export const ZONES = {
  blue: {
    tag: 'Azul/Amar.', title: 'Ciudades reales (zonas azul y amarilla)', cities: ['Bridgewatch', 'Fort Sterling', 'Lymhurst', 'Martlock', 'Thetford'],
    rule: 'La ruta directa cruza zonas amarillas, donde jugadores marcados para PvP pueden derribarte (no matarte). Hay desvío solo por azul, casi siempre más largo.',
  },
  red: {
    tag: 'Roja', title: 'Zona roja (te pueden matar)', cities: ['Caerleon'],
    rule: 'Para llegar cruzas zonas amarillas, donde te pueden derribar, y rojas, donde te pueden matar.',
  },
  mists: {
    tag: 'Brumas', title: 'Brumas y caminos (alto riesgo)', cities: ['Brecilien'],
    rule: 'No tiene camino por el mundo abierto: se entra por las brumas o los caminos de Avalon.',
  },
} as const
export type ZoneId = keyof typeof ZONES
export const ZONE_IDS = Object.keys(ZONES) as ZoneId[]

export const zoneOf = (city: string): ZoneId =>
  ZONE_IDS.find((z) => (ZONES[z].cities as readonly string[]).includes(city)) ?? 'mists'

/** La zona más peligrosa entre las de un recorrido. */
export const worstZone = (...cities: string[]): ZoneId =>
  ZONE_IDS[Math.max(...cities.map((c) => ZONE_IDS.indexOf(zoneOf(c))))]

export const SAFE_CITIES: readonly string[] = ZONES.blue.cities

const COLORS = ['azul', 'amarillo', 'rojo'] as const

/** Rutas entre dos ciudades, en el sentido pedido. Vacío si no hay camino fijo (Brecilien). */
export function route(a: string, b: string) {
  const found = ROUTES[[a, b].sort().join('|')]
  if (!found) return []
  const describe = (key: 'safe' | 'fast', title: string) => {
    const list = a < b ? found[key] : [...found[key]].reverse()
    return {
      key, title,
      maps: list.length - 1,
      red: list.filter((m) => m[1] === 2).length,
      yellow: list.filter((m) => m[1] === 1).length,
      steps: list.map(([name, level]) => ({ name, color: COLORS[level] })),
    }
  }
  const caerleon = a === 'Caerleon' || b === 'Caerleon'
  const safe = describe('safe', caerleon ? 'Menos roja' : 'Segura')
  const fast = describe('fast', 'Rápida')
  // Si la prudente no es más larga, no hay nada que elegir.
  const same = fast.maps === safe.maps && fast.red === safe.red && fast.yellow >= safe.yellow
  return same ? [{ ...safe, title: caerleon ? 'Única recomendada' : 'Segura y rápida' }] : [safe, fast]
}
