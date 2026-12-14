<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import Farm from '../components/Farm.vue'
import SellPlan from '../components/SellPlan.vue'
import Strategy from '../components/Strategy.vue'
import { iconUrl } from '../lib/builds'
import { fetchCaptures } from '../lib/captures'
import { applyTrade, type Amount, appraise, combine, lineId, lineKey, loadInventory, makeLine, MAX_QTY, merge, minTier, parseInventory, placeName, saveInventory, serialize, type Line } from '../lib/inventory'
import { age, CITIES, REGIONS } from '../lib/prices'
import type { Recipe } from '../lib/refine'
import { focusPoints, origin } from '../lib/settings'
import { CITY_COLORS, isStale, maxEnchantOf, RESOURCES, type ResourceKey } from '../lib/resources'
import { region, usePrices } from '../lib/usePrices'
import { SAFE_CITIES } from '../lib/zones'

const lines = ref<Line[]>(loadInventory())
const TABS = { plan: 'Qué hacer', vender: 'Vender', farmear: 'Farmear', recursos: 'Mis recursos' } as const
const tab = ref<keyof typeof TABS>('plan')
// Sin recursos, lo único útil es cargarlos.
const current = computed(() => (lines.value.length ? tab.value : 'recursos'))
const notice = ref('')

// Con las recetas también se piden los precios de lo refinado.
const recipes = ref<Record<string, Recipe>>({})
onMounted(async () => {
  try {
    const body = (await (await fetch('/recipes.json')).json()) as unknown
    if (body && typeof body === 'object' && !Array.isArray(body)) recipes.value = body as Record<string, Recipe>
  } catch {
    // Sin recetas el plan solo compara formas de vender.
  }
})
const { rows, loading, error, load } = usePrices(() =>
  lines.value.flatMap((l) => {
    const r = recipes.value[lineId(l)]
    return r ? [lineId(l), r.out, ...(r.prev ? [r.prev] : [])] : [lineId(l)]
  }),
)
const safeRows = computed(() => rows.value.filter((r) => SAFE_CITIES.includes(r.city)))
// Qué se mira: todo, lo que lleva el personaje o el banco de una ciudad.
const ALL = 'all'
const scope = ref(ALL)
const inScope = computed(() => (scope.value === ALL ? lines.value : lines.value.filter((l) => (l.place ?? '') === scope.value)))
const places = computed(() =>
  [ALL, '', ...CITIES].map((key) => {
    const list = key === ALL ? lines.value : lines.value.filter((l) => (l.place ?? '') === key)
    return {
      key,
      title: key === ALL ? 'Todo' : key || 'Personaje',
      count: list.length,
      value: appraise(list, safeRows.value, 'now').split,
    }
  }),
)
const toSell = computed(() => combine(inScope.value))
// Vender «todo» en un viaje exige recogerlo antes, si está repartido.
const pickup = computed(() => {
  const held = places.value.filter((p) => p.key !== ALL && p.count)
  return scope.value === ALL && held.length > 1 ? held : []
})
// Mirar el banco de una ciudad es decir dónde estás: la ruta sale de ahí.
function look(key: string) {
  scope.value = key
  if (SAFE_CITIES.includes(key) && inScope.value.length) origin.value = key
}
const result = computed(() => appraise(inScope.value, safeRows.value, 'now'))
const groups = computed(() => {
  const map = new Map<string, { total: number; items: (typeof result.value.detail)[number][] }>()
  for (const d of result.value.detail) {
    const title = RESOURCES[d.line.resource][d.line.refined ? 'refined' : 'raw']
    const group = map.get(title) ?? { total: 0, items: [] }
    group.total += d.total
    group.items.push(d)
    map.set(title, group)
  }
  return [...map]
})
// Lo que había antes de cargar capturas. Sobrevive a recargar y caduca al editar a mano.
const BEFORE = 'forja.inventory.prev'
const previous = ref(readBefore())
function readBefore(): Line[] | undefined {
  try {
    const list = parseInventory(localStorage.getItem(BEFORE) ?? '[]')
    return list.length ? list : undefined
  } catch {
    return undefined
  }
}
function forget() {
  previous.value = undefined
  localStorage.removeItem(BEFORE)
}
// Vender o refinar no lo puede leer del juego: se anota y se puede deshacer.
let focusBefore: number | '' | undefined
/** De qué sitios sale: el indicado y el que se esté mirando; después, la mochila. */
const sources = (city: string) => (scope.value === ALL ? [city, ''] : [scope.value])
function trade(next: Line[], message: string) {
  const before = lines.value
  if (persist(next, message)) {
    previous.value = before
    localStorage.setItem(BEFORE, serialize(before))
  }
}
function sold(items: Amount[], city: string) {
  focusBefore = undefined
  const only = scope.value === ALL ? lines.value : inScope.value
  const rest = lines.value.filter((l) => !only.includes(l))
  trade(merge([...rest, ...applyTrade(only, items, sources(city))]), 'Descontado de tu inventario.')
}
function refined(spent: Amount[], gained: Amount & { place: string }, focus: number) {
  focusBefore = focus ? focusPoints.value : undefined
  if (focus) focusPoints.value = Math.max(0, Number(focusPoints.value) - focus) || ''
  const only = scope.value === ALL ? lines.value : inScope.value
  const rest = lines.value.filter((l) => !only.includes(l))
  trade(merge([...rest, ...applyTrade(only, spent, sources(gained.place), [gained])]), 'Anotado el refinado.')
}

function persist(next: Line[], message: string): boolean {
  lines.value = next
  const saved = saveInventory(next)
  notice.value = saved ? message : 'El navegador no permitió guardar. Exporta tu inventario.'
  if (previous.value) forget()
  return saved
}

/** Las capturas renuevan los sitios que traen; lo anotado en otros sitios se queda. */
function renew(incoming: Line[]): boolean {
  const before = lines.value
  const places = new Set(incoming.map((l) => l.place ?? ''))
  const kept = before.some((l) => l.place) ? before.filter((l) => !places.has(l.place ?? '')) : []
  const saved = persist(merge([...kept, ...incoming]), `Cargadas ${incoming.length} líneas de tus capturas.`)
  if (saved && before.length) {
    previous.value = before
    localStorage.setItem(BEFORE, serialize(before))
  }
  return saved
}

const add = ref({ resource: 'wood' as ResourceKey, refined: false, tier: 4, enchant: 0, qty: 1, place: '' })
watch(scope, (now) => (add.value.place = now === ALL ? '' : now))
const tiers = computed(() => {
  const first = minTier(add.value.resource, add.value.refined)
  return Array.from({ length: 9 - first }, (_, i) => first + i)
})
const enchants = computed(() => {
  const max = add.value.tier >= 4 ? maxEnchantOf(add.value.resource, add.value.refined) : 0
  return Array.from({ length: max + 1 }, (_, i) => i)
})
watch([tiers, enchants], () => {
  add.value.tier = Math.max(add.value.tier, tiers.value[0])
  add.value.enchant = Math.min(add.value.enchant, enchants.value.length - 1)
})

function addLine() {
  const line = makeLine(lineId(add.value), add.value.qty, add.value.place)
  if (!line) return void (notice.value = 'La cantidad debe ser un número entero mayor que cero.')
  persist(merge([...lines.value, line]), 'Añadido.')
}

// Se guarda mientras se escribe: así un refresco de precios no pisa lo tecleado.
function setQty(target: Line, event: Event) {
  const qty = Number((event.target as HTMLInputElement).value)
  if (!makeLine(lineId(target), qty)) return
  persist(lines.value.map((l) => (lineKey(l) === lineKey(target) ? { ...l, qty } : l)), 'Cantidad actualizada.')
}

function restoreQty(target: Line, event: Event) {
  const input = event.target as HTMLInputElement
  if (!makeLine(lineId(target), Number(input.value))) input.value = String(target.qty)
}

const remove = (target: Line) => persist(lines.value.filter((l) => lineKey(l) !== lineKey(target)), 'Quitado.')

function move(target: Line, event: Event) {
  const place = (event.target as HTMLSelectElement).value
  persist(merge(lines.value.map((l) => (lineKey(l) === lineKey(target) ? { ...l, place } : l))), `Movido a ${placeName(place)}.`)
}

async function importFile(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  try {
    if (file.size > 200_000) throw new Error('El archivo es demasiado grande')
    const incoming = parseInventory(await file.text())
    if (!lines.value.length || confirm('¿Reemplazar el inventario actual por el del archivo?'))
      persist(incoming, `Importadas ${incoming.length} líneas.`)
  } catch (e) {
    notice.value = `No se importó. ${e instanceof Error ? e.message : ''}`
  }
  input.value = ''
}

// Lo leído de las capturas del jugador; es un archivo local que no va al repositorio.
async function loadCaptures() {
  try {
    const response = await fetch('/inventario.json')
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    const incoming = parseInventory(await response.text())
    if (!lines.value.length || confirm('¿Actualizar tu inventario con las capturas?')) renew(incoming)
  } catch {
    notice.value = 'No encontré el inventario de tus capturas.'
  }
}

const shots = ref<string[]>([])
const SEEN = 'forja.captures'

// Unas capturas nuevas se cargan solas, una vez; lo que había se puede recuperar.
onMounted(async () => {
  const captures = await fetchCaptures()
  if (!captures) return
  shots.value = captures.archivos
  if (localStorage.getItem(SEEN) === captures.version) return
  try {
    const incoming = parseInventory(await (await fetch('/inventario.json')).text())
    if (renew(incoming)) localStorage.setItem(SEEN, captures.version)
  } catch {
    notice.value = 'Hay capturas nuevas, pero no pude leer su inventario.'
  }
})

function undo() {
  if (focusBefore !== undefined) focusPoints.value = focusBefore
  focusBefore = undefined
  persist(previous.value!, 'Recuperado tu inventario anterior.')
}

function exportFile() {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([serialize(lines.value)], { type: 'application/json' }))
  link.download = 'inventario.json'
  link.click()
  URL.revokeObjectURL(link.href)
}

const name = (l: Line) =>
  `${RESOURCES[l.resource][l.refined ? 'refined' : 'raw']} T${l.tier}${l.enchant ? `.${l.enchant}` : ''}`
const icon = (l: Line) => {
  const [id] = lineId(l).split('@')
  return iconUrl({ id, enchant: l.enchant })
}
const silver = (n: number) => n.toLocaleString('es-CO')
// Aviso cuando mucho valor depende de una sola cotización.
const fragile = (d: { list: unknown[]; total: number }) => d.list.length === 1 && d.total > result.value.split * 0.15
</script>

<template>
  <div class="inventory">
    <div class="heading">
      <div>
        <h2>Mi inventario</h2>
      </div>
      <div class="row">
        <label>Servidor
          <select v-model="region">
            <option v-for="(label, key) in REGIONS" :key="key" :value="key">{{ label }}</option>
          </select>
        </label>
      </div>
    </div>

    <p v-if="previous" class="panel undo">
      Tu inventario cambió.
      <span>
        <button type="button" data-testid="undo" @click="undo">Volver al anterior</button>
        <button type="button" data-testid="keep" @click="forget">Así está bien</button>
      </span>
    </p>
    <details v-if="shots.length" class="shot-fold">
      <summary>Ver tus capturas ({{ shots.length }})</summary>
    <ul class="shots" aria-label="Tus capturas">
      <li v-for="(file, i) in shots" :key="file">
        <a :href="`/capturas/${file}`" target="_blank" rel="noopener">
          <img :src="`/capturas/${file}`" :alt="`Captura ${i + 1}: ${file}`" loading="lazy" />
          <span>Captura {{ i + 1 }}</span>
        </a>
      </li>
    </ul>
    </details>

    <div v-if="lines.length" class="tabs" role="group" aria-label="Vista del inventario">
      <button v-for="(label, key) in TABS" :key="key" type="button" :aria-pressed="current === key" @click="tab = key">{{ label }}</button>
    </div>

    <div v-if="lines.length" class="places" role="group" aria-label="Dónde está cada cosa">
      <button v-for="p in places" :key="p.key" type="button" :data-place="p.key" :class="{ vacant: !p.count, unsafe: p.key && p.key !== ALL && !SAFE_CITIES.includes(p.key) }" :aria-pressed="scope === p.key" @click="look(p.key)">
        <span class="title">{{ p.key && p.key !== ALL ? 'Banco · ' : '' }}{{ p.title }}</span>
        <strong>{{ p.count ? silver(p.value) : '—' }}</strong>
        <small>{{ p.count === 1 ? '1 recurso' : `${p.count} recursos` }}</small>
      </button>
    </div>
    <p v-if="lines.length" class="hint note">Cifras: vendiendo ya, sin impuestos.</p>
    <p v-if="pickup.length" class="panel old" data-testid="pickup">
      Está repartido en {{ pickup.length }} sitios: para un solo viaje, junta antes
      <template v-for="(p, i) in pickup" :key="p.key">{{ i ? ', ' : '' }}{{ placeName(p.key) }} ({{ p.count }})</template>.
    </p>
    <p v-if="lines.length && !inScope.length" class="panel" data-testid="empty-place">
      No hay nada anotado en {{ placeName(scope) }}.
      <template v-if="scope">Guarda la captura como <code>Banco_1_{{ scope.replace(' ', '_') }}.png</code> en la carpeta <code>inventario</code> y pídeme que la lea, o añádelo en «Mis recursos».</template>
      <template v-else>Guarda una captura de tu mochila como <code>Personaje_1.png</code> en la carpeta <code>inventario</code> y pídeme que la lea, o añádelo en «Mis recursos».</template>
    </p>

    <p role="status" class="hint">{{ notice || (loading && lines.length ? 'Consultando precios…' : '') }}</p>
    <div v-if="error" role="alert" class="panel error">
      {{ error }} <button type="button" @click="load">Reintentar</button>
    </div>

    <!-- v-show conserva lo marcado al cambiar de pestaña -->
    <Strategy v-if="inScope.length && current === 'plan'" :lines="toSell" :rows="rows" :recipes="recipes" :loading="loading" @sold="sold" @refined="refined" />

    <div v-show="current === 'vender'">
      <SellPlan v-if="inScope.length" :key="scope" :lines="toSell" :rows="rows" :loading="loading" />
    </div>

    <Farm v-if="current === 'farmear'" :lines="inScope" :rows="rows" />

    <div v-show="current === 'recursos'">
      <p v-if="lines.length" class="hint">Valor de cada recurso si lo vendes ya en la ciudad real que más paga, antes de impuestos.</p>
      <p v-if="!lines.length" class="panel">Tu inventario está vacío. Importa un archivo o añade recursos a mano.</p>
      <details class="panel adder" :open="!lines.length">
        <summary>Añadir, importar o exportar</summary>
        <form class="add" @submit.prevent="addLine">
      <div class="row">
        <label>Recurso
          <select v-model="add.resource"><option v-for="(r, key) in RESOURCES" :key="key" :value="key">{{ r.raw }}</option></select>
        </label>
        <label>Estado
          <select v-model="add.refined"><option :value="false">Crudo</option><option :value="true">Refinado</option></select>
        </label>
        <label>Nivel
          <select v-model.number="add.tier"><option v-for="t in tiers" :key="t" :value="t">T{{ t }}</option></select>
        </label>
        <label>Encantamiento
          <select v-model.number="add.enchant"><option v-for="e in enchants" :key="e" :value="e">.{{ e }}</option></select>
        </label>
        <label>Dónde está
          <select v-model="add.place" data-testid="add-place">
            <option value="">Personaje</option>
            <option v-for="c in CITIES" :key="c" :value="c">Banco de {{ c }}</option>
          </select>
        </label>
        <label class="qty">Cantidad<input v-model.number="add.qty" type="number" min="1" :max="MAX_QTY" data-testid="add-qty" /></label>
        <button type="submit" class="primary">Añadir</button>
      </div>
      <div class="row">
        <button type="button" data-testid="captures" @click="loadCaptures">Cargar mis capturas</button>
        <label class="file">Importar archivo<input type="file" accept="application/json,.json" @change="importFile" /></label>
        <button type="button" :disabled="!lines.length" @click="exportFile">Exportar</button>
        <button type="button" :disabled="!lines.length || loading" @click="load">Actualizar precios</button>
      </div>
    </form>
      </details>
      <details v-for="[title, group] in groups" :key="title" class="panel group">
        <summary>{{ title }} <small>{{ group.items.length }}</small> <strong>{{ silver(group.total) }}</strong></summary>
        <ul class="rows stock">
          <li v-for="d in group.items" :key="lineKey(d.line)" class="panel" :data-line="lineId(d.line)">
            <img :src="icon(d.line)" alt="" width="48" height="48" loading="lazy" />
        <div class="what">
          <strong>{{ name(d.line) }}</strong>
          <label class="move">En
            <select :value="d.line.place ?? ''" :aria-label="`Dónde está ${name(d.line)}`" @change="move(d.line, $event)">
              <option value="">Personaje</option>
              <option v-for="c in CITIES" :key="c" :value="c">Banco de {{ c }}</option>
            </select>
          </label>
          <span v-if="d.best"><i :style="{ background: CITY_COLORS[d.best.city] }" />{{ d.best.city }} a {{ silver(d.best.price) }}</span>
          <span v-else class="hint">{{ loading ? '…' : 'Sin datos' }}</span>
          <small v-if="d.best" :class="{ old: isStale(d.best.date) }">{{ age(d.best.date) }}{{ isStale(d.best.date) ? ' ⚠' : '' }}</small>
          <small v-if="fragile(d)" class="old">⚠ Solo una ciudad tiene dato: confírmalo en el juego.</small>
        </div>
        <label class="qty">Cantidad
          <input type="number" inputmode="numeric" min="1" :max="MAX_QTY" :value="d.line.qty" :aria-label="`Cantidad de ${name(d.line)}`" @input="setQty(d.line, $event)" @change="restoreQty(d.line, $event)" />
        </label>
        <span class="price total">{{ silver(d.total) }}</span>
        <button type="button" :aria-label="`Quitar ${name(d.line)}`" @click="remove(d.line)">✕</button>
          </li>
        </ul>
      </details>
    </div>
  </div>
</template>
