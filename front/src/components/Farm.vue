<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { iconUrl } from '../lib/builds'
import { COLORS, farmable, spots, type Zone } from '../lib/farm'
import { lineId, type Line } from '../lib/inventory'
import type { PriceRow } from '../lib/prices'
import { RESOURCES } from '../lib/resources'
import { origin } from '../lib/settings'
import { freshOnly } from '../lib/strategy'
import { SAFE_CITIES } from '../lib/zones'

const props = defineProps<{ lines: Line[]; rows: PriceRow[] }>()
const zones = ref<Zone[]>()
const failed = ref(false)
const every = ref(false)
onMounted(async () => {
  try {
    const body = (await (await fetch('/farm.json')).json()) as unknown
    if (!Array.isArray(body) || !body.every((z) => z && typeof z === 'object' && 'nodes' in z)) throw new Error('formato')
    zones.value = body as Zone[]
  } catch {
    failed.value = true
  }
})

const from = computed(() => (SAFE_CITIES.includes(origin.value) ? origin.value : 'Lymhurst'))
// Lo que se cobra vendiendo ya en la ciudad real que más paga.
const price = (id: string) =>
  Math.max(0, ...freshOnly(props.rows).filter((r) => r.item_id === id && SAFE_CITIES.includes(r.city)).map((r) => r.buy_price_max ?? 0))
const found = computed(() =>
  farmable(props.lines, price).map((r) => ({ ...r, byColor: spots(zones.value ?? [], r.id, from.value) })),
)

function name(id: string) {
  const match = /^T(\d)_([A-Z]+?)(?:_LEVEL(\d)@\d)?$/.exec(id)!
  const r = Object.values(RESOURCES).find((x) => x.rawId === match[2])!
  return `${r.raw} T${match[1]}${match[3] ? `.${match[3]}` : ''}`
}
const icon = (key: string) => {
  const [id, enchant] = key.split('@')
  return iconUrl({ id, enchant: Number(enchant ?? 0) })
}
const silver = (n: number) => n.toLocaleString('es-CO')
</script>

<template>
  <section class="farm" aria-label="Dónde farmear">
    <p v-if="failed" class="panel error" role="alert">No pude cargar las zonas. Genera el archivo con «npm run farm».</p>
    <p v-else-if="!zones" class="panel">Cargando zonas…</p>
    <p v-else-if="!found.length" class="panel">No tienes recursos crudos anotados.</p>
    <template v-else>
      <label class="points">Salgo de
        <select :value="from" data-testid="farm-from" @change="origin = ($event.target as HTMLSelectElement).value">
          <option v-for="c in SAFE_CITIES" :key="c">{{ c }}</option>
        </select>
      </label>
      <p class="hint">Ordenados por lo que paga cada unidad. Toca uno para ver sus zonas.</p>
      <details v-for="r in every ? found : found.slice(0, 8)" :key="r.id" class="panel farm-item" :data-farm="r.id">
        <summary>
          <img :src="icon(r.id)" alt="" width="32" height="32" loading="lazy" />
          <span><strong>{{ name(r.id) }}</strong><small>tienes {{ silver(r.have) }}</small></span>
          <b>{{ r.price ? `${silver(r.price)} c/u` : 'sin precio' }}</b>
        </summary>
        <p v-if="r.byColor.every((l) => !l.length)" class="hint">No sale en las zonas reales: búscalo en las Tierras Lejanas.</p>
        <template v-for="(list, color) in r.byColor" :key="color">
          <div v-if="list.length">
            <h3><span :class="['zone', COLORS[color].css]">{{ COLORS[color].tag }}</span> <small>{{ COLORS[color].rule }}</small></h3>
            <ul>
              <li v-for="s in list" :key="s.zone.name">
                <strong>{{ s.zone.name }}</strong>
                <small>
                  {{ s.zone.biome }} · {{ s.maps === undefined ? 'sin camino de este color' : `a ${s.maps} mapas` }} · {{ silver(s.nodes) }} nodos{{ s.rich ? ' (zona rica)' : '' }}{{ s.enchanted === undefined ? '' : ` · ${s.enchanted} % de encantados` }}
                </small>
              </li>
            </ul>
          </div>
        </template>
      </details>
      <button v-if="!every && found.length > 8" type="button" class="more" data-testid="farm-more" @click="every = true">Ver {{ found.length - 8 }} más</button>
      <p class="hint"><small>Recursos por bioma y nivel según los archivos del juego; que cada mapa use esa tabla lo deduzco de su nombre. No cuenta cuánta gente hay farmeando. El animal cazado da piel además de los nodos.</small></p>
    </template>
  </section>
</template>
