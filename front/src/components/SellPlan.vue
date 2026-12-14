<script setup lang="ts">
import { computed, ref } from 'vue'
import { useVolume, volumeKey } from '../lib/history'
import { iconUrl } from '../lib/builds'
import { lineId, type Line } from '../lib/inventory'
import { age, CITIES, type PriceRow } from '../lib/prices'
import { CITY_COLORS, isStale, RESOURCES } from '../lib/resources'
import { advise, byCity, type Advice } from '../lib/sellplan'
import { origin as from, salesTax, SETUP_FEE } from '../lib/settings'
import { SAFE_CITIES } from '../lib/zones'
import MarketOptions from './MarketOptions.vue'
import RoutePair from './RoutePair.vue'
import ZoneTag from './ZoneTag.vue'

const props = defineProps<{ lines: Line[]; rows: PriceRow[]; loading: boolean }>()

const skipped = ref(new Set<string>())
const amounts = ref<Record<string, number>>({})
const premium = ref(10)
const name = (l: Line) =>
  `${RESOURCES[l.resource][l.refined ? 'refined' : 'raw']} T${l.tier}${l.enchant ? `.${l.enchant}` : ''}`
const names = computed(() => new Map(props.lines.map((l) => [lineId(l), name(l)])))
// Nunca se vende más de lo que hay en el inventario.
const amount = (l: Line) => Math.min(l.qty, Math.max(1, Math.floor(amounts.value[lineId(l)] || l.qty)))

const trip = ref<'one' | 'split'>('one')
const side = ref<'safe' | 'risky'>('safe')
// Vacío: la que más pague del lado elegido.
const chosen = ref('')
const selected = computed(() => props.lines.filter((l) => !skipped.value.has(lineId(l))))
const adviceIn = (where: string, rows = props.rows): Advice[] =>
  selected.value.map((l) =>
    advise(lineId(l), amount(l), rows, { tax: salesTax.value, setup: SETUP_FEE, premium: premium.value, city: where }),
  )
const sum = (list: { total: number }[]) => list.reduce((total, s) => total + s.total, 0)

// Cuánto se saca llevando todo a cada ciudad.
const ranking = computed(() =>
  CITIES.map((c) => {
    const list = adviceIn(c)
    return { city: c, safe: SAFE_CITIES.includes(c), found: list.filter((a) => a.pick).length, total: sum(byCity(list)) }
  })
    .filter((c) => c.found)
    .sort((a, b) => b.total - a.total),
)
const sides = computed(() =>
  [
    { key: 'safe' as const, title: 'Venta segura', note: 'Ciudades reales: ve por la ruta azul.' },
    { key: 'risky' as const, title: 'Venta no segura', note: 'Caerleon (zona roja) y Brecilien (brumas).' },
  ].map((s) => ({ ...s, best: ranking.value.find((c) => c.safe === (s.key === 'safe')) })),
)
const destination = computed(() => chosen.value || sides.value.find((s) => s.key === side.value)?.best?.city || '')
// Repartir en el lado seguro no sale de las ciudades reales.
const sideRows = computed(() => (side.value === 'safe' ? props.rows.filter((r) => SAFE_CITIES.includes(r.city)) : props.rows))
const advice = computed(() => (trip.value === 'one' ? adviceIn(destination.value) : adviceIn('', sideRows.value)))
// Una fila por recurso, agrupadas; la fila desmarcada se conserva para poder volver a marcarla.
const groups = computed(() => {
  const byId = new Map(advice.value.map((a) => [a.id, a]))
  const map = new Map<string, { line: Line; id: string; advice?: Advice }[]>()
  for (const line of props.lines) {
    const id = lineId(line)
    const title = RESOURCES[line.resource][line.refined ? 'refined' : 'raw']
    map.set(title, [...(map.get(title) ?? []), { line, id, advice: byId.get(id) }])
  }
  return [...map]
})
const unsold = computed(() => advice.value.filter((a) => !a.pick))
const stops = computed(() => byCity(advice.value))
const total = computed(() => sum(stops.value))
const split = computed(() => byCity(adviceIn('', sideRows.value)))
const extra = computed(() => sum(split.value) - total.value)

// Lo que se cobra ya frente a lo que queda pendiente de que alguien compre la orden.
const actions = computed(() =>
  (['now', 'order'] as const).map((key) => {
    const items = advice.value.filter((a) => a.pick === key)
    return { key, items, total: items.reduce((t, a) => t + a[key]!.total, 0) }
  }),
)
const old = computed(() => advice.value.filter((a) => a.pick && isStale(a[a.pick]!.quote.date)).length)

const volume = useVolume(() =>
  advice.value.flatMap((a) => (a.order ? [[a.id, a.order.quote.city] as [string, string]] : [])),
)
const sold = (a: Advice) => (a.order ? volume.value.get(volumeKey(a.id, a.order.quote.city)) : undefined)

function pickSide(key: 'safe' | 'risky') {
  side.value = key
  chosen.value = ''
  trip.value = 'one'
}

function choose(name: string) {
  // «La que más pague» se queda en el lado en el que estabas.
  if (name) side.value = SAFE_CITIES.includes(name) ? 'safe' : 'risky'
  chosen.value = name
  trip.value = 'one'
}

function toggle(id: string) {
  const next = new Set(skipped.value)
  if (!next.delete(id)) next.add(id)
  skipped.value = next
}
const all = (on: boolean) => (skipped.value = on ? new Set() : new Set(props.lines.map(lineId)))
const lineOf = computed(() => new Map(props.lines.map((l) => [lineId(l), l])))
const icon = (id: string) => iconUrl({ id: id.split('@')[0], enchant: lineOf.value.get(id)!.enchant })
const silver = (n: number) => n.toLocaleString('es-CO')
const how = (pick: 'now' | 'order') => (pick === 'now' ? 'Vende ya' : 'Publica orden')
</script>

<template>
  <section class="sell" aria-label="Quiero vender">
    <div v-if="selected.length && ranking.length" class="sides" role="group" aria-label="Dónde vender">
      <button
        v-for="s in sides" :key="s.key" type="button" :class="['panel', 'side', s.key]" :data-testid="`side-${s.key}`"
        :aria-pressed="side === s.key" :disabled="!s.best" @click="pickSide(s.key)"
      >
        <span class="side-title">{{ s.title }}</span>
        <template v-if="s.best">
          <strong><i :style="{ background: CITY_COLORS[s.best.city] }" />{{ s.best.city }}</strong>
          <span class="money">{{ silver(s.best.total) }}</span>
          <span>Vendes {{ s.best.found }} de {{ selected.length }} recursos</span>
        </template>
        <strong v-else>Sin precios hoy</strong>
        <small>{{ s.note }}</small>
      </button>
    </div>

    <div class="tabs two" role="group" aria-label="Tipo de viaje">
      <button type="button" :aria-pressed="trip === 'one'" @click="trip = 'one'">Un solo viaje</button>
      <button type="button" :aria-pressed="trip === 'split'" @click="trip = 'split'">Repartir</button>
    </div>

    <p v-if="!selected.length" class="panel">Marca al menos un recurso.</p>
    <p v-else-if="!stops.length" class="panel">{{ loading ? 'Consultando precios…' : 'No hay precios para lo que marcaste.' }}</p>
    <div v-else class="panel plan" data-testid="plan">
      <p class="lead">{{ trip === 'one' ? 'Lleva todo a' : `Recorre ${stops.length} ${stops.length === 1 ? 'ciudad' : 'ciudades'}` }}</p>
      <h3>
        <template v-if="trip === 'one'"><i :style="{ background: CITY_COLORS[destination] }" />{{ destination }} <ZoneTag :city="destination" /></template>
        <span data-testid="total">{{ silver(total) }}</span>
      </h3>
      <template v-if="trip === 'one'">
        <label class="from">Estoy en
          <select v-model="from" data-testid="from">
            <option value="">Elige para ver la ruta</option>
            <option v-for="c in [...SAFE_CITIES, 'Caerleon']" :key="c" :value="c">{{ c }}</option>
          </select>
        </label>
        <RoutePair v-if="from && from !== destination" :from="from" :to="destination" />
        <p v-else-if="from" class="hint" data-testid="here">Ya estás en {{ destination }}: no hace falta viajar.</p>
      </template>
      <p class="split-money">
        <span>Cobras ya <strong data-testid="cash">{{ silver(actions[0].total) }}</strong></span>
        <span>En órdenes, si se venden <strong>{{ silver(actions[1].total) }}</strong></span>
      </p>
      <div v-if="total" class="share" aria-hidden="true">
        <b class="cash" :style="{ flexGrow: actions[0].total }" /><b class="wait" :style="{ flexGrow: actions[1].total }" />
      </div>
      <p v-if="trip === 'one' && extra > 0" class="hint">
        Repartiendo en {{ split.length }} ciudades serían {{ silver(extra) }} más.
      </p>
      <p v-if="unsold.length" class="old">Sin precio aquí: {{ unsold.map((a) => names.get(a.id)).join(', ') }}.</p>
      <p v-if="old" class="old">⚠ {{ old }} de los precios usados tienen más de 24 h.</p>

      <div v-if="trip === 'one'" class="todo">
        <template v-for="g in actions" :key="g.key">
          <details v-if="g.items.length">
            <summary :class="g.key">{{ how(g.key) }} ({{ g.items.length }}) <span>{{ silver(g.total) }}</span></summary>
            <ul>
              <li v-for="a in g.items" :key="a.id">
                <img :src="icon(a.id)" alt="" width="40" height="40" loading="lazy" />
                <span><strong>{{ names.get(a.id) }}</strong><small>{{ silver(a.qty) }} × {{ silver(a[g.key]!.quote.price) }}</small></span>
                <b>{{ silver(a[g.key]!.total) }}</b>
              </li>
            </ul>
          </details>
        </template>
      </div>
      <div v-else class="stops">
        <details v-for="s in stops" :key="s.city">
          <summary><i :style="{ background: CITY_COLORS[s.city] }" />{{ s.city }} <ZoneTag :city="s.city" /> · {{ silver(s.total) }} <small>{{ s.items.length }} {{ s.items.length === 1 ? 'recurso' : 'recursos' }}</small></summary>
          <p v-if="stops.length > 1 && s.total < total * 0.02" class="old">
            Esta parada es menos del 2 % del total: probablemente no compense el viaje.
          </p>
          <ul>
            <li v-for="a in s.items" :key="a.id">
              <strong>{{ how(a.pick!) }}</strong>: {{ silver(a.qty) }} × {{ names.get(a.id) }} a {{ silver(a[a.pick!]!.quote.price) }}
            </li>
          </ul>
        </details>
      </div>
    </div>

    <details v-if="ranking.length" class="panel compare">
      <summary>Comparar ciudades</summary>
      <ul class="ranking">
        <li v-for="c in ranking" :key="c.city">
          <button type="button" :aria-pressed="trip === 'one' && destination === c.city" @click="choose(c.city)">
            <span><i :style="{ background: CITY_COLORS[c.city] }" />{{ c.city }} <ZoneTag :city="c.city" /></span>
            <span class="bar"><b :style="{ width: `${(c.total / ranking[0].total) * 100}%`, background: CITY_COLORS[c.city] }" /></span>
            <span class="price">{{ silver(c.total) }}<small>{{ c.found }}/{{ selected.length }}</small></span>
          </button>
        </li>
      </ul>
    </details>

    <details class="panel settings">
      <summary>Ajustes de la venta · impuesto {{ salesTax }} %</summary>
      <MarketOptions />
      <div class="row">
        <label>Ciudad del viaje
          <select :value="chosen" data-testid="sell-city" @change="choose(($event.target as HTMLSelectElement).value)">
            <option value="">La que más pague</option>
            <option v-for="c in CITIES" :key="c" :value="c">{{ c }}</option>
          </select>
        </label>
        <label>Publicar solo si gano al menos (%)<input v-model.number="premium" type="number" min="0" data-testid="premium" /></label>
      </div>
    </details>

    <details class="pick">
      <summary class="panel">Elegir qué vender ({{ selected.length }} de {{ lines.length }})</summary>
    <div class="row">
      <button type="button" @click="all(true)">Marcar todo</button>
      <button type="button" @click="all(false)">Desmarcar</button>
    </div>

    <section v-for="[title, items] in groups" :key="title" class="group">
      <h3>{{ title }}</h3>
      <ul class="rows">
        <li v-for="r in items" :key="r.id" class="panel sell-row" :class="{ off: !r.advice }" :data-advice="r.id">
          <label class="check">
            <input type="checkbox" :checked="!skipped.has(r.id)" @change="toggle(r.id)" />
            {{ name(r.line) }}
          </label>
          <label class="qty">De {{ silver(r.line.qty) }}
            <input
              type="number" min="1" :max="r.line.qty" :value="amount(r.line)" :disabled="!r.advice"
              :aria-label="`Cantidad a vender de ${name(r.line)}`"
              @change="amounts[r.id] = Number(($event.target as HTMLInputElement).value)"
            />
          </label>
          <template v-if="r.advice">
            <div class="options">
              <div v-for="key in (['now', 'order'] as const)" :key="key" :class="{ chosen: r.advice.pick === key }">
                <span>{{ key === 'now' ? 'Vender ya' : 'Publicar orden' }}{{ r.advice.pick === key ? ' ✓' : '' }}</span>
                <template v-if="r.advice[key]">
                  <strong>{{ silver(r.advice[key]!.total) }}</strong>
                  <small>{{ r.advice[key]!.quote.city }} a {{ silver(r.advice[key]!.quote.price) }} · {{ age(r.advice[key]!.quote.date) }}</small>
                </template>
                <strong v-else>—</strong>
              </div>
            </div>
            <p class="steps">{{ loading ? '…' : r.advice.reason }}</p>
            <p v-if="sold(r.advice) !== undefined" class="steps" :class="{ old: r.advice.qty > sold(r.advice)! }">
              En {{ r.advice.order!.quote.city }} se venden ~{{ silver(sold(r.advice)!) }} al día{{ r.advice.qty > sold(r.advice)! ? ': tu orden puede tardar varios días' : '' }}.
            </p>
          </template>
        </li>
      </ul>
    </section>
    </details>
  </section>
</template>
