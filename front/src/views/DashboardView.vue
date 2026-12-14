<script setup lang="ts">
import { computed, ref } from 'vue'
import { bestSales, entries, tripsByZone } from '../lib/dashboard'
import { useVolume, volumeKey } from '../lib/history'
import { lineId, loadInventory, placeName } from '../lib/inventory'
import { premiumAccount, salesTax, SETUP_FEE } from '../lib/settings'
import { SAFE_CITIES, ZONE_IDS, ZONES } from '../lib/zones'
import RoutePair from '../components/RoutePair.vue'
import ZoneTag from '../components/ZoneTag.vue'
import { iconUrl } from '../lib/builds'
import { age, REGIONS } from '../lib/prices'
import { CITY_COLORS, isStale, RESOURCES } from '../lib/resources'
import { region, usePrices } from '../lib/usePrices'
import { isWide } from '../lib/wide'

const open = isWide()
const refined = ref(false)
const enchant = ref(0)
const tier = ref(4)
const by = ref<'percent' | 'profit'>('profit')
const includeStale = ref(false)

const list = computed(() => entries(refined.value, enchant.value))
const { rows, loading, error, load } = usePrices(() => list.value.map((e) => e.key))

// Lo anotado en el inventario, para saber cuánto hay de cada cosa.
const stock = loadInventory()
const held = (key: string) => {
  const mine = stock.filter((l) => lineId(l) === key)
  if (!mine.length) return ''
  const qty = mine.reduce((total, l) => total + l.qty, 0)
  return `Tienes ${qty.toLocaleString('es-CO')} · ${mine.map((l) => placeName(l.place)).join(', ')}`
}
const cards = computed(() => bestSales(rows.value, list.value, tier.value))
// Primero la respuesta: a qué ciudad llevar cada recurso.
const stops = computed(() => {
  const byCity = new Map<string, typeof cards.value>()
  for (const c of cards.value) byCity.set(c.best?.city ?? '', [...(byCity.get(c.best?.city ?? '') ?? []), c])
  return [...byCity]
    .map(([city, items]) => ({ city, items }))
    .sort((a, b) => Number(!a.city) - Number(!b.city) || b.items.length - a.items.length)
})
const table = computed(() =>
  (Object.keys(RESOURCES) as (keyof typeof RESOURCES)[]).flatMap((key) => {
    const card = cards.value.find((c) => c.resource === key)
    if (!card?.best) return []
    const cells = SAFE_CITIES.map((city) => {
      const q = card.safe.find((s) => s.city === city)
      return {
        city, q,
        share: q ? Math.min(100, (q.price / card.best!.price) * 100) : 0,
        best: !!q && card.tied.some((t) => t.city === city),
        old: !!q && isStale(q.date),
      }
    })
    return [{ ...card, cells }]
  }),
)
const SHORT: Record<string, string> = { Bridgewatch: 'Bridge', 'Fort Sterling': 'Sterling', Lymhurst: 'Lym', Martlock: 'Mart', Thetford: 'Thet' }
const capital = ref(100_000)
const maxUnits = ref(999)
const groups = computed(() =>
  tripsByZone(rows.value, list.value, {
    includeStale: includeStale.value, capital: capital.value, maxUnits: maxUnits.value, tax: salesTax.value, setup: SETUP_FEE, by: by.value,
  }).map((g) => {
    const all = g.trips.length + g.orders.length
    // De entrada, tres por zona: el resto se pide.
    const limit = expanded.value.has(g.zone) ? all : 3
    const now = g.trips.slice(0, limit)
    const lists = [
      { order: false, list: now, start: 0 },
      { order: true, list: g.orders.slice(0, limit - now.length), start: now.length },
    ].filter((l) => l.list.length)
    return { ...g, lists, hidden: Math.max(0, all - limit) }
  }),
)
const expanded = ref(new Set<string>())
const volume = useVolume(() => groups.value.flatMap((g) => g.lists.flatMap((l) => l.list).map((t): [string, string] => [t.key, t.to.city])))
const sold = (key: string, city: string) => volume.value.get(volumeKey(key, city))
// Cuánto fiarse: manda el precio más viejo de los dos.
const trust = (a: string, b: string) => {
  const hours = (Date.now() - Math.min(Date.parse(`${a}Z`), Date.parse(`${b}Z`))) / 3_600_000
  if (hours <= 6) return { level: 'fresh', text: 'Precios recientes' }
  if (hours <= 24) return { level: 'verify', text: 'Confirma en el juego antes de ir' }
  return { level: 'stale', text: 'Precios antiguos' }
}

function setEnchant(value: number) {
  enchant.value = value
  if (value && tier.value < 4) tier.value = 4
}

const name = (key: keyof typeof RESOURCES) => RESOURCES[key][refined.value ? 'refined' : 'raw']
const silver = (n: number) => n.toLocaleString('es-CO')
const icon = (id: string) => iconUrl({ id, enchant: enchant.value })
const link = (key: string) => `#recursos/${key}/${refined.value ? 1 : 0}/${enchant.value}`
</script>

<template>
  <div class="dashboard">
    <details class="fold" :open="open">
      <summary class="fold-title panel">Filtros: {{ refined ? 'Refinado' : 'Crudo' }} · .{{ enchant }} · {{ REGIONS[region] }}</summary>
    <div class="toolbar panel">
      <fieldset class="segmented">
        <legend>Estado</legend>
        <button type="button" :aria-pressed="!refined" @click="refined = false">Crudo</button>
        <button type="button" :aria-pressed="refined" @click="refined = true">Refinado</button>
      </fieldset>
      <fieldset class="segmented">
        <legend>Encantamiento</legend>
        <button v-for="e in [0, 1, 2, 3, 4]" :key="e" type="button" :aria-pressed="enchant === e" @click="setEnchant(e)">.{{ e }}</button>
      </fieldset>
      <label>Servidor
        <select v-model="region">
          <option v-for="(label, key) in REGIONS" :key="key" :value="key">{{ label }}</option>
        </select>
      </label>
    </div>
    </details>

    <p role="status" class="hint">{{ loading ? 'Consultando precios…' : '' }}</p>
    <div v-if="error" role="alert" class="panel error">
      {{ error }} <button type="button" @click="load">Reintentar</button>
    </div>

    <template v-else>
      <section aria-labelledby="sales">
        <div class="heading">
          <div>
            <h2 id="sales">Quién paga más</h2>
            <p class="hint">Por vender ya una unidad de T{{ tier }} en ciudad real. Toca un recurso para ver todos sus niveles.</p>
          </div>
          <label>Nivel
            <select v-model.number="tier" data-testid="tier">
              <option v-for="t in [2, 3, 4, 5, 6, 7, 8]" :key="t" :value="t" :disabled="enchant > 0 && t < 4">T{{ t }}</option>
            </select>
          </label>
        </div>
        <ul class="cards">
          <li v-for="s in stops" :key="s.city" class="panel stop" :data-city="s.city">
            <h3 v-if="s.city">
              <span class="verb">Lleva a</span>
              <span class="where"><i :style="{ background: CITY_COLORS[s.city] }" />{{ s.city }}</span>
            </h3>
            <h3 v-else><span class="verb">{{ loading ? 'Consultando…' : 'Sin datos' }}</span></h3>
            <ul>
              <li v-for="c in s.items" :key="c.key">
                <a class="sale" :href="link(c.resource)" :style="{ '--accent': RESOURCES[c.resource].color }">
                  <img :src="icon(c.id)" alt="" width="44" height="44" />
                  <span class="about">
                    <span class="title">{{ name(c.resource) }}</span>
                    <small v-if="c.best" :class="{ old: isStale(c.best.date) }">{{ age(c.best.date) }}{{ isStale(c.best.date) ? ' ⚠' : '' }}</small>
                    <small v-if="held(c.key)" class="held">{{ held(c.key) }}</small>
                  </span>
                  <span v-if="c.best" class="money">
                    <strong>{{ silver(c.best.price) }}</strong>
                    <small v-if="c.lead !== undefined">{{ c.lead ? `+${c.lead}% que` : 'igual que' }} {{ c.second!.city }}</small>
                    <small v-else>única con precio</small>
                  </span>
                </a>
                <small v-if="c.risk" class="risk">No segura: {{ c.risk.city }} paga {{ silver(c.risk.price) }}</small>
              </li>
            </ul>
          </li>
        </ul>
        <details v-if="table.length" class="panel city-table">
        <summary>Comparar las cinco ciudades</summary>
        <table class="compare-cities">
          <caption>Las cinco ciudades reales, T{{ tier }}. La barra llena es la que más paga; «—» es sin precio y ⚠, de hace más de un día.</caption>
          <thead>
            <tr>
              <th scope="col"><span class="sr-only">Recurso</span></th>
              <th v-for="city in SAFE_CITIES" :key="city" scope="col">
                <i :style="{ background: CITY_COLORS[city] }" /><span class="full">{{ city }}</span><abbr class="short" :title="city">{{ SHORT[city] }}</abbr>
              </th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in table" :key="row.key">
              <th scope="row"><img :src="icon(row.id)" alt="" width="36" height="36" /><span class="full">{{ name(row.resource) }}</span><span class="sr-only short">{{ name(row.resource) }}</span></th>
              <td v-for="cell in row.cells" :key="cell.city" :class="{ best: cell.best, aged: cell.old }">
                <span>{{ cell.q ? silver(cell.q.price) : '—' }}{{ cell.old ? ' ⚠' : '' }}</span>
                <span class="meter" aria-hidden="true"><b :style="{ width: `${cell.share}%` }" /></span>
              </td>
            </tr>
          </tbody>
        </table>
        </details>
      </section>

      <section aria-labelledby="deals">
        <div class="heading">
          <div>
            <h2 id="deals">Mejores viajes</h2>
            <p class="hint">Compras en una ciudad, llevas la carga y vendes en otra. Pon tu plata y lo que puedes cargar.</p>
          </div>
          <fieldset class="segmented">
            <legend>Ordenar por</legend>
            <button type="button" :aria-pressed="by === 'profit'" @click="by = 'profit'">Más ganancia</button>
            <button type="button" :aria-pressed="by === 'percent'" @click="by = 'percent'">Mejor %</button>
          </fieldset>
        </div>
        <div class="panel budget">
          <label>Plata para invertir<input v-model.number="capital" type="number" min="0" step="1000" data-testid="capital" /></label>
          <label>Unidades por viaje<input v-model.number="maxUnits" type="number" min="1" data-testid="units" /></label>
          <label class="check"><input v-model="premiumAccount" type="checkbox" data-testid="premium-account" /> Tengo premium</label>
          <label class="check"><input v-model="includeStale" type="checkbox" data-testid="stale" /> Incluir datos de más de 24 h</label>
        </div>
        <p class="hint" data-testid="explain">
          {{ by === 'percent'
            ? 'Mejor %: lo que ganas por cada 100 de plata invertida. Sirve si tienes poca plata; no dice cuál deja más.'
            : 'Más ganancia: la plata total que deja el viaje con tus cifras.' }}
          Ya descontado el impuesto de venta ({{ salesTax }} %).
        </p>
        <details v-for="g in groups" :key="g.zone" class="zone-group" :data-zone="g.zone" :open="open && g.zone === 'blue'">
        <summary><span :class="['zone', g.zone]">{{ ZONES[g.zone].tag }}</span> {{ ZONES[g.zone].title }}</summary>
        <p class="hint">{{ ZONES[g.zone].rule }}</p>
        <p v-if="!loading && !g.lists.length" class="panel" data-testid="no-trips">
          Hoy no hay viajes con ganancia en este grupo: {{ g.zone === 'blue' ? 'revisa tus cifras o incluye datos antiguos.' : 'no compensa arriesgar la carga.' }}
        </p>
        <template v-for="l in g.lists" :key="String(l.order)">
        <p v-if="l.order" class="old older" data-testid="orders">
          Publicando orden de venta: ganas solo cuando alguien compre, puede tardar días. Ya descontada la comisión del {{ SETUP_FEE.toLocaleString('es-CO') }} %.
        </p>
        <ol class="deals">
          <li v-for="(d, i) in l.list" :key="d.key" class="panel" :style="{ '--accent': RESOURCES[d.resource].color }">
            <header>
              <span class="rank">{{ l.start + i + 1 }}</span>
              <img :src="icon(d.id)" alt="" width="48" height="48" loading="lazy" />
              <div class="what">
                <a :href="link(d.resource)">{{ name(d.resource) }} T{{ d.tier }}{{ enchant ? `.${enchant}` : '' }}</a>
              </div>
              <div class="gain">
                <small>{{ l.order ? 'Ganarías' : 'Ganas' }}</small>
                <strong>+{{ silver(d.gain) }}</strong>
              </div>
            </header>
            <details class="trip">
            <summary>{{ d.from.city }} → {{ d.to.city }} · ver compra, venta y ruta</summary>
            <div class="legs">
              <div>
                <h3>1 · Compra en <i :style="{ background: CITY_COLORS[d.from.city] }" />{{ d.from.city }}</h3>
                <dl>
                  <dt>Cantidad</dt><dd>{{ silver(d.units) }} unidades</dd>
                  <dt>Precio por unidad</dt><dd>{{ silver(d.from.price) }}</dd>
                  <dt class="sum">Pagas en total</dt><dd class="sum">{{ silver(d.invest) }}</dd>
                </dl>
                <small>Precio visto {{ age(d.from.date) }}</small>
              </div>
              <div>
                <h3>2 · {{ l.order ? 'Publica en' : 'Vende en' }} <i :style="{ background: CITY_COLORS[d.to.city] }" />{{ d.to.city }}</h3>
                <dl>
                  <dt>Cantidad</dt><dd>{{ silver(d.units) }} unidades</dd>
                  <dt>{{ l.order ? 'Publicas a, por unidad' : 'Te pagan por unidad' }}</dt><dd>{{ silver(d.to.price) }}</dd>
                  <dt class="sum">{{ l.order ? 'Recibes si se vende' : 'Recibes, sin impuesto' }}</dt><dd class="sum">{{ silver(d.income) }}</dd>
                </dl>
                <small>Precio visto {{ age(d.to.date) }}</small>
                <small v-if="sold(d.key, d.to.city) !== undefined" :class="{ old: d.units > sold(d.key, d.to.city)! }">
                  Allí se venden unas {{ silver(sold(d.key, d.to.city)!) }} al día{{ d.units > sold(d.key, d.to.city)! ? ': llevas de más' : '' }}
                </small>
              </div>
            </div>
            <RoutePair :from="d.from.city" :to="d.to.city" />
            </details>
            <footer>
              <span class="ret">+{{ d.percent }}% sobre lo invertido</span>
              <span :class="['trust', trust(d.from.date, d.to.date).level]">{{ trust(d.from.date, d.to.date).text }}</span>
            </footer>
          </li>
        </ol>
        </template>
        <button v-if="g.hidden" type="button" class="more" @click="expanded = new Set([...expanded, g.zone])">Ver {{ g.hidden }} más</button>
        </details>
        <details class="panel zone-guide">
          <summary>Qué significa cada zona</summary>
          <ul>
            <li v-for="z in ZONE_IDS" :key="z">
              <span :class="['zone', z]">{{ ZONES[z].tag }}</span> <b>{{ ZONES[z].cities.join(', ') }}.</b> {{ ZONES[z].rule }}
            </li>
            <li><span class="zone black">Negra</span> Todos pueden matar y morir. La fuente de precios no tiene datos de sus mercados.</li>
          </ul>
          <p class="hint">Las ciudades no dejan de ser seguras: el color es el del camino. En azul, las guías avisan de la excepción de las facciones.</p>
        </details>
        <p class="hint"><small>No sabemos cuántas unidades hay a la venta. «Se venden al día» es un promedio de la última semana.</small></p>
      </section>
    </template>
  </div>
</template>
