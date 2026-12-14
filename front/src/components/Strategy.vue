<script setup lang="ts">
import { computed, ref } from 'vue'
import { iconUrl } from '../lib/builds'
import { priceKey, useVolume, volumeKey } from '../lib/history'
import { lineId, type Amount, type Line } from '../lib/inventory'
import type { PriceRow } from '../lib/prices'
import type { Recipe } from '../lib/refine'
import { refineAdvice, type RefineTip } from '../lib/refinadvice'
import RefineTips from './RefineTips.vue'
import { CITY_COLORS, RESOURCES } from '../lib/resources'
import { fee, focusPoints, salesTax, SETUP_FEE } from '../lib/settings'
import { strategy, type Action, type Move } from '../lib/strategy'

const props = defineProps<{ lines: Line[]; rows: PriceRow[]; recipes: Record<string, Recipe>; loading: boolean }>()

const emit = defineEmits<{ sold: [items: Amount[], city: string]; refined: [spent: Amount[], gained: Amount & { place: string }, focus: number] }>()
const done = (moves: Move[], city: string) => emit('sold', moves.map(({ id, qty }) => ({ id, qty })), city)
function cooked(t: RefineTip) {
  const prev = t.recipe.prev ? [{ id: t.recipe.prev, qty: t.use + t.made }] : []
  emit('refined', [{ id: t.id, qty: t.qty - t.plan.leftover }, ...prev], { id: t.recipe.out, qty: t.plan.output, place: t.city }, t.spent)
}

const items = computed(() => props.lines.map((l) => ({ id: lineId(l), qty: l.qty })))
const tips = computed(() =>
  refineAdvice(items.value, props.recipes, props.rows, { tax: salesTax.value, setup: SETUP_FEE, fee: fee.value, focus: Math.max(0, Number(focusPoints.value) || 0) }),
)
// Lo que se refina, y lo que se gasta refinando, no se vende aparte.
const toSell = computed(() => {
  const used = new Map<string, number>()
  for (const t of tips.value.filter((x) => x.worth)) {
    used.set(t.id, (used.get(t.id) ?? 0) + t.qty)
    if (t.use) used.set(t.recipe.prev!, (used.get(t.recipe.prev!) ?? 0) + t.use)
  }
  return items.value.map((i) => ({ id: i.id, qty: i.qty - (used.get(i.id) ?? 0) })).filter((i) => i.qty > 0)
})
const plan = computed(() => strategy(toSell.value, props.rows, { tax: salesTax.value, setup: SETUP_FEE }))
const refined = computed(() => tips.value.filter((t) => t.worth))
const refinedMoney = computed(() => refined.value.reduce((sum, t) => sum + t.money, 0))
const refinedSure = computed(() => refined.value.filter((t) => t.how === 'now').reduce((sum, t) => sum + t.money, 0))
const refinedGain = computed(() => refined.value.reduce((sum, t) => sum + t.gain, 0))

const STEPS: { key: Action; title: string; help: string }[] = [
  { key: 'now', title: 'Vende ya', help: 'Cobras al momento: vende a la orden de compra.' },
  { key: 'order', title: 'Publica orden de venta', help: 'Cobras cuando alguien compre; puede tardar días.' },
]
const byStep = (list: Move[]) =>
  STEPS.map((s) => {
    const moves = list.filter((m) => m.action === s.key).sort((a, b) => b.total - a.total)
    return { ...s, moves, total: moves.reduce((sum, m) => sum + m.total, 0) }
  }).filter((s) => s.moves.length)
// Repartir por ciudades deja más; un solo viaje es más cómodo.
const mode = ref<'cities' | 'one'>('cities')
const stops = computed(() => {
  const list = mode.value === 'cities'
    ? plan.value.stops
    : [{ city: plan.value.city, total: plan.value.total, moves: plan.value.moves.filter((m) => m.action) }]
  return list.map((s) => ({ ...s, steps: byStep(s.moves) }))
})
const selling = computed(() => stops.value.reduce((sum, s) => sum + s.total, 0))
const money = computed(() => selling.value + refinedMoney.value)
const sure = computed(() =>
  refinedSure.value + stops.value.flatMap((s) => s.moves).filter((m) => m.action === 'now').reduce((sum, m) => sum + m.total, 0),
)
const waiting = computed(() => money.value - sure.value)
const unpriced = computed(() => (mode.value === 'cities' ? plan.value.unpriced : plan.value.moves.filter((m) => !m.action)))
// En un solo viaje, lo que allí no se vende pero sí en otra ciudad.
const away = computed(() =>
  mode.value === 'cities'
    ? plan.value.elsewhere
    : plan.value.stops.filter((s) => s.city !== plan.value.city).flatMap((s) => s.moves.filter((m) => unpriced.value.some((u) => u.id === m.id)).map((m) => ({ ...m, city: s.city }))).concat(plan.value.elsewhere),
)
const hopeless = computed(() => unpriced.value.filter((m) => !away.value.some((a) => a.id === m.id)))
// Frente a venderlo todo ya y tal cual.
const extra = computed(() => refinedGain.value + selling.value - plan.value.base)

const waits = (m: Move) => m.action === 'order'
// El historial dice a qué precio y cuántas unidades se vendieron de verdad.
const volume = useVolume(() => [
  ...stops.value.flatMap((s) => s.moves.map((m): [string, string] => [m.id, s.city])),
  ...refined.value.map((t): [string, string] => [t.recipe.out, t.plan.refinedSale!.city]),
])
const average = (id: string, city: string) => volume.value.get(priceKey(id, city))
const sold = (m: Move, city: string) => volume.value.get(volumeKey(m.id, city))

function name(id: string) {
  const match = /^T(\d)_([A-Z]+?)(?:_LEVEL(\d)@\d)?$/.exec(id)!
  const r = Object.values(RESOURCES).find((x) => x.rawId === match[2] || x.refinedId === match[2])!
  return `${r.rawId === match[2] ? r.raw : r.refined} T${match[1]}${match[3] ? `.${match[3]}` : ''}`
}
const icon = (key: string) => {
  const [id, enchant] = key.split('@')
  return iconUrl({ id, enchant: Number(enchant ?? 0) })
}
const silver = (n: number) => n.toLocaleString('es-CO')
</script>

<template>
  <section class="strategy" aria-label="Mi mejor jugada">
    <p v-if="!money" class="panel">{{ loading ? 'Calculando tu mejor jugada…' : 'No hay precios recientes para decidir. Prueba más tarde o mira «Vender».' }}</p>
    <template v-else>
      <div class="tabs two" role="group" aria-label="Cómo viajar">
        <button type="button" :aria-pressed="mode === 'cities'" data-testid="by-cities" @click="mode = 'cities'">Por ciudades</button>
        <button type="button" :aria-pressed="mode === 'one'" data-testid="one-trip" @click="mode = 'one'">Un solo viaje</button>
      </div>
      <div class="panel verdict-card" data-testid="strategy">
        <p class="lead">Tu mejor jugada: {{ refined.length ? 'refinar y vender' : stops.length > 1 ? `repartir en ${stops.length} ciudades` : 'un viaje a' }}</p>
        <h3 v-if="stops.length === 1 && !refined.length"><i :style="{ background: CITY_COLORS[stops[0].city] }" />{{ stops[0].city }}</h3>
        <p class="big" data-testid="strategy-total">{{ silver(money) }}</p>
        <p v-if="extra > 0" class="extra">+{{ silver(extra) }} más que venderlo todo ya y sin refinar</p>
        <p class="split-money">
          <span>Cobras ya <strong>{{ silver(sure) }}</strong></span>
          <span>Depende de que compren <strong>{{ silver(waiting) }}</strong></span>
        </p>
        <p v-if="mode === 'one' && plan.split > plan.total" class="hint">Repartiendo por ciudades serían {{ silver(plan.split - plan.total) }} más.</p>
        <p v-if="mode === 'cities' && stops.length > 1" class="hint">Vendiendo lo que no refinas en un solo viaje a {{ plan.city }}, el total sería {{ silver(plan.total + refinedMoney) }}.</p>
      </div>

      <RefineTips v-if="tips.length" :tips="tips" :history="volume" @done="cooked" />
      <h3 v-if="stops.length" class="part">Vender <span>{{ silver(selling) }}</span></h3>

      <details v-for="(stop, n) in stops" :key="stop.city" class="panel city-stop" :data-stop="stop.city">
        <summary>
          <div>
            <small>{{ stops.length > 1 ? `Parada ${n + 1} · lleva a` : 'Lleva todo a' }}</small>
            <h3><i :style="{ background: CITY_COLORS[stop.city] }" />{{ stop.city }}</h3>
          </div>
          <div class="sum">
            <strong>{{ silver(stop.total) }}</strong>
            <small>{{ stop.moves.length === 1 ? '1 recurso' : `${stop.moves.length} recursos` }}</small>
          </div>
        </summary>
        <ol class="steps-list">
          <li v-for="(s, i) in stop.steps" :key="s.key" class="panel" :data-step="s.key">
            <header>
              <span class="num">{{ i + 1 }}</span>
              <div><h4>{{ s.title }}</h4><small>{{ s.help }}</small></div>
              <strong>{{ silver(s.total) }}</strong>
            </header>
            <ul>
              <li v-for="m in s.moves" :key="m.id">
                <img :src="icon(m.id)" alt="" width="40" height="40" loading="lazy" />
                <span class="what">
                  <strong>{{ name(m.id) }}</strong>
                  <small>{{ silver(m.qty) }} × {{ silver(m.price!) }}</small>
                  <small v-if="average(m.id, stop.city)" :class="{ old: waits(m) && m.price! > average(m.id, stop.city)! * 1.2 }">
                    Se vendió de media a {{ silver(average(m.id, stop.city)!) }} en 7 días{{ waits(m) && m.price! > average(m.id, stop.city)! * 1.2 ? ': tu orden pide bastante más' : '' }}.
                  </small>
                  <small v-if="waits(m) && sold(m, stop.city) !== undefined && m.qty > sold(m, stop.city)!" class="old">
                    Allí se venden unas {{ silver(sold(m, stop.city)!) }} al día: llevas de más.
                  </small>
                </span>
                <span class="gain">
                  <b>{{ silver(m.total) }}</b>
                  <small v-if="m.action === 'order' && m.total > m.base">+{{ silver(m.total - m.base) }}</small>
                  <button type="button" class="done" :data-sold="m.id" :aria-label="`Ya lo vendí: ${name(m.id)}`" @click="done([m], stop.city)">Ya lo vendí</button>
                </span>
              </li>
            </ul>
          </li>
        </ol>
        <button type="button" class="done all" data-testid="sold-all" @click="done(stop.moves.filter((m) => m.action), stop.city)">Vendí todo lo de {{ stop.city }}</button>
      </details>

      <div v-if="away.length" class="panel" data-testid="elsewhere">
        No entran en la ruta porque no compensa el viaje:
        <ul>
          <li v-for="m in away" :key="m.id">{{ name(m.id) }} × {{ silver(m.qty) }}: {{ silver(m.total) }} en {{ m.city }}.</li>
        </ul>
      </div>
      <p v-if="hopeless.length" class="panel old">Sin un precio reciente que valga, guárdalos: {{ hopeless.map((m) => name(m.id)).join(', ') }}.</p>
      <p class="hint">
        <small>Una ciudad de más solo entra en la ruta si aporta al menos un 3 % del total. No se vende a precios de saldo. Precios de menos de 24 h, impuesto de venta {{ salesTax }} % ya descontado. Refinar usa el bono de cada ciudad y {{ fee }} de coste de estación (ponlo en «Refinar»); el foco se calcula sin especialización: si la tienes, te alcanzará para más. No cuenta el peso ni el riesgo del camino.</small>
      </p>
    </template>
  </section>
</template>
