<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import ZoneTag from '../components/ZoneTag.vue'
import { iconUrl } from '../lib/builds'
import { age, CITIES, REGIONS } from '../lib/prices'
import { CITY_COLORS, isStale, maxEnchantOf, quotes, RESOURCES, variants, type Mode, type ResourceKey } from '../lib/resources'
import { region, usePrices } from '../lib/usePrices'
import { isWide } from '../lib/wide'

const open = isWide()
const props = defineProps<{ initial?: { resource: ResourceKey; refined: boolean; enchant: number } }>()
const resource = ref<ResourceKey>(props.initial?.resource ?? 'wood')
const refined = ref(props.initial?.refined ?? false)
const enchant = ref(Math.min(props.initial?.enchant ?? 0, maxEnchantOf(resource.value, refined.value)))
const mode = ref<Mode>('sell')
const cities = ref<string[]>([...CITIES])


const info = computed(() => RESOURCES[resource.value])
const title = computed(() => info.value[refined.value ? 'refined' : 'raw'])
const items = computed(() => variants(resource.value, refined.value, enchant.value))
const { rows, loading, error, load } = usePrices(() => items.value.map((i) => i.key))

// Las columnas siguen siempre el orden de CITIES: así cada ciudad no cambia de sitio.
const columns = computed(() => CITIES.filter((c) => cities.value.includes(c)))
const table = computed(() =>
  items.value.map((item) => {
    const list = quotes(rows.value, item.key, mode.value, columns.value)
    const best = list[0]
    const cells = columns.value.map((city) => {
      const q = list.find((x) => x.city === city)
      const gap = q && best ? Math.round(((q.price - best.price) / best.price) * 100) : 0
      return { city, q, gap, isBest: !!q && q.price === best.price }
    })
    return { ...item, best, cells }
  }),
)
const leader = computed(() => {
  const wins = new Map<string, number>()
  for (const row of table.value)
    for (const c of row.cells) if (c.isBest) wins.set(c.city, (wins.get(c.city) ?? 0) + 1)
  const [top] = [...wins].sort((a, b) => b[1] - a[1])
  return top ? { city: top[0], wins: top[1] } : null
})
const coverage = computed(() => {
  const cells = table.value.flatMap((r) => r.cells)
  return {
    total: cells.length,
    known: cells.filter((c) => c.q).length,
    fresh: cells.filter((c) => c.q && !isStale(c.q.date)).length,
  }
})

watch([resource, refined], () => {
  enchant.value = Math.min(enchant.value, maxEnchantOf(resource.value, refined.value))
})

function toggleCity(city: string) {
  const next = cities.value.includes(city) ? cities.value.filter((c) => c !== city) : [...cities.value, city]
  if (next.length) cities.value = next
}

const silver = (n: number) => n.toLocaleString('es-CO')
const icon = (id: string, level: number) => iconUrl({ id, enchant: level })
</script>

<template>
  <div class="resources" :style="{ '--accent': info.color }">
    <div class="picker-cards" role="group" aria-label="Recurso">
      <button
        v-for="(r, key) in RESOURCES" :key="key" type="button" class="resource" :style="{ '--accent': r.color }"
        :aria-pressed="resource === key" @click="resource = key"
      >
        <img :src="icon(`T4_${refined ? r.refinedId : r.rawId}`, 0)" alt="" width="56" height="56" />
        <span>{{ refined ? r.refined : r.raw }}</span>
      </button>
    </div>

    <details class="fold" :open="open">
      <summary class="fold-title panel">Filtros: {{ mode === 'buy' ? 'Comprar' : 'Vender' }} · {{ refined ? 'Refinado' : 'Crudo' }} · .{{ enchant }} · {{ REGIONS[region] }}</summary>
    <div class="toolbar panel">
      <fieldset class="segmented">
        <legend>Estado</legend>
        <button type="button" :aria-pressed="!refined" @click="refined = false">Crudo</button>
        <button type="button" :aria-pressed="refined" @click="refined = true">Refinado</button>
      </fieldset>
      <fieldset class="segmented">
        <legend>Quiero</legend>
        <button type="button" :aria-pressed="mode === 'buy'" @click="mode = 'buy'">Comprar</button>
        <button type="button" :aria-pressed="mode === 'sell'" @click="mode = 'sell'">Vender</button>
      </fieldset>
      <fieldset class="segmented">
        <legend>Encantamiento</legend>
        <button
          v-for="e in [0, 1, 2, 3, 4]" :key="e" type="button" :aria-pressed="enchant === e"
          :disabled="e > maxEnchantOf(resource, refined)" @click="enchant = e"
        >.{{ e }}</button>
      </fieldset>
      <label>Servidor
        <select v-model="region">
          <option v-for="(label, key) in REGIONS" :key="key" :value="key">{{ label }}</option>
        </select>
      </label>
      <details class="cities">
        <summary>Ciudades ({{ columns.length }} de {{ CITIES.length }})</summary>
        <div class="chips" role="group" aria-label="Ciudades">
          <button
            v-for="c in CITIES" :key="c" type="button" class="chip" :aria-pressed="cities.includes(c)" @click="toggleCity(c)"
          ><i :style="{ background: CITY_COLORS[c] }" />{{ c }}</button>
        </div>
      </details>
    </div>
    </details>

    <div class="heading">
      <div>
        <h2>{{ title }}{{ enchant ? ` .${enchant}` : '' }}</h2>
        <p class="hint">
          {{ mode === 'buy' ? 'Lo que pagas por comprar ya en el mercado.' : 'Lo que recibes por vender ya a una orden de compra, sin impuestos.' }}
        </p>
      </div>
      <dl v-if="!loading && !error && coverage.known" class="stats">
        <div v-if="leader">
          <dt>{{ mode === 'buy' ? 'Más barata' : 'Paga mejor' }} en {{ leader.wins }} de {{ table.length }} niveles</dt>
          <dd><i :style="{ background: CITY_COLORS[leader.city] }" />{{ leader.city }} <ZoneTag :city="leader.city" /></dd>
        </div>
        <div>
          <dt>Datos de las últimas 24 h</dt>
          <dd>{{ coverage.fresh }} <small>de {{ coverage.total }} precios</small></dd>
        </div>
      </dl>
    </div>
    <p role="status" class="hint">{{ loading ? 'Consultando precios…' : '' }}</p>
    <div v-if="error" role="alert" class="panel error">
      {{ error }} <button type="button" @click="load">Reintentar</button>
    </div>

    <div v-else class="panel board" :aria-busy="loading">
      <table class="matrix">
        <caption class="sr-only">Precios por nivel y ciudad</caption>
        <thead>
          <tr>
            <th scope="col">Nivel</th>
            <th scope="col" class="best-col">{{ mode === 'buy' ? 'Mejor compra' : 'Mejor venta' }}</th>
            <th v-for="c in columns" :key="c" scope="col"><i :style="{ background: CITY_COLORS[c] }" />{{ c }} <ZoneTag :city="c" /></th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in table" :key="row.key" :data-tier="row.tier">
            <th scope="row">
              <img :src="icon(row.id, enchant)" alt="" width="48" height="48" loading="lazy" />
              <span>T{{ row.tier }}{{ enchant ? `.${enchant}` : '' }}</span>
            </th>
            <td class="best-col" data-best>
              <template v-if="row.best">
                <strong>{{ silver(row.best.price) }}</strong>
                <small>{{ row.best.city }}</small>
                <ZoneTag :city="row.best.city" />
              </template>
              <small v-else>{{ loading ? '…' : 'Sin datos' }}</small>
            </td>
            <td
              v-for="cell in row.cells" :key="cell.city" :data-city="cell.city"
              :class="{ best: cell.isBest, stale: cell.q && isStale(cell.q.date), empty: !cell.q }"
            >
              <span class="city"><i :style="{ background: CITY_COLORS[cell.city] }" />{{ cell.city }} <ZoneTag :city="cell.city" /></span>
              <template v-if="cell.q">
                <span class="price">{{ silver(cell.q.price) }}</span>
                <small>{{ cell.gap ? `${cell.gap > 0 ? '+' : ''}${cell.gap}% · ` : '' }}{{ age(cell.q.date) }}{{ isStale(cell.q.date) ? ' ⚠' : '' }}</small>
              </template>
              <span v-else class="price">{{ loading ? '…' : '—' }}</span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <p class="hint"><small>⚠ dato de más de 24 h. El porcentaje compara con la mejor ciudad. Precios aportados por jugadores.</small></p>
  </div>
</template>
