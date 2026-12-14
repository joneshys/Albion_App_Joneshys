<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { iconUrl } from '../lib/builds'
import { combine, lineId, loadInventory } from '../lib/inventory'
import MarketOptions from '../components/MarketOptions.vue'
import ZoneTag from '../components/ZoneTag.vue'
import { age, CITIES, REGIONS } from '../lib/prices'
import { fee, manualReturn, risky, salesTax, SETUP_FEE } from '../lib/settings'
import { SAFE_CITIES } from '../lib/zones'
import { planRefine, type Recipe } from '../lib/refine'
import { returnRate } from '../lib/refinadvice'
import { isStale, RESOURCES } from '../lib/resources'
import { region, usePrices } from '../lib/usePrices'

const lines = combine(loadInventory().filter((l) => !l.refined))
const recipes = ref<Record<string, Recipe>>({})
const failed = ref(false)
const how = ref<'now' | 'order'>('now')
const chosen = ref('')
const cities = computed(() => (risky.value ? CITIES : CITIES.filter((c) => SAFE_CITIES.includes(c))))
const city = computed(() => (cities.value.includes(chosen.value) ? chosen.value : ''))

onMounted(async () => {
  try {
    const response = await fetch('/recipes.json')
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    recipes.value = await response.json()
  } catch {
    failed.value = true
  }
})

const { rows, loading, error, load } = usePrices(() =>
  lines.flatMap((l) => {
    const r = recipes.value[lineId(l)]
    return r ? [lineId(l), r.out, ...(r.prev ? [r.prev] : [])] : []
  }),
)

const plans = computed(() => {
  const open = rows.value.filter((r) => cities.value.includes(r.city))
  // Publicar una orden paga además la comisión.
  const tax = salesTax.value + (how.value === 'order' ? SETUP_FEE : 0)
  return lines.map((line) => {
    const id = lineId(line)
    const recipe = recipes.value[id]
    const plan = recipe
      ? planRefine(id, line.qty, recipe, open, {
          returnRate: typeof manualReturn.value === 'number' ? manualReturn.value : returnRate(id, city.value), tax, fee: fee.value, how: how.value, city: city.value,
        })
      : null
    return { id, line, recipe, plan }
  })
})
const totals = computed(() => {
  const comparable = plans.value.filter((p) => p.plan?.gain !== undefined)
  return {
    count: comparable.length,
    gain: comparable.reduce((sum, p) => sum + Math.max(0, p.plan!.gain!), 0),
    worth: comparable.filter((p) => p.plan!.gain! > 0).length,
  }
})

// Primero lo que conviene refinar; el resto queda plegado.
const groups = computed(() => {
  const worth = plans.value.filter((p) => (p.plan?.gain ?? 0) > 0)
  const rest = plans.value.filter((p) => !worth.includes(p))
  return [
    { key: 'worth', items: worth.sort((a, b) => b.plan!.gain! - a.plan!.gain!) },
    { key: 'rest', items: rest },
  ].filter((g) => g.items.length)
})
const silver = (n: number) => n.toLocaleString('es-CO')
const label = (key: string) => {
  const [id] = key.split('@')
  const match = /^T(\d)_([A-Z]+)(?:_LEVEL(\d))?$/.exec(id)!
  const r = Object.values(RESOURCES).find((x) => x.rawId === match[2] || x.refinedId === match[2])!
  return `${r.rawId === match[2] ? r.raw : r.refined} T${match[1]}${match[3] ? `.${match[3]}` : ''}`
}
const icon = (key: string) => {
  const [id, enchant] = key.split('@')
  return iconUrl({ id, enchant: Number(enchant ?? 0) })
}
</script>

<template>
  <div class="refine">
    <div class="heading">
      <div>
        <h2>Crudo o refinado</h2>
        <p class="hint">Con los recursos crudos de tu inventario: cuánto sacas vendiéndolos tal cual o refinados.</p>
      </div>
    </div>

    <p v-if="failed" role="alert" class="panel error">No se pudieron cargar las recetas. Ejecuta «npm run catalog» y recarga.</p>
    <p v-if="!lines.length" class="panel">No tienes recursos crudos. <a href="#inventario">Cárgalos en Inventario</a>.</p>

    <template v-else>
      <p role="status" class="hint">{{ loading ? 'Consultando precios…' : '' }}</p>
      <div v-if="error" role="alert" class="panel error">{{ error }} <button type="button" @click="load">Reintentar</button></div>

      <dl v-if="totals.count" class="totals">
        <div class="panel hero">
          <dt>{{ totals.worth ? 'Ganancia extra si refinas solo lo que conviene' : 'Con estos ajustes' }}</dt>
          <dd data-testid="gain">{{ totals.worth ? silver(totals.gain) : 'Vende todo crudo' }}</dd>
          <dd class="sub">{{ totals.worth ? `${totals.worth} de ${totals.count} recursos comparables rinden más refinados` : `Ninguno de los ${totals.count} recursos comparables rinde más refinado` }}</dd>
        </div>
      </dl>

      <details class="panel settings">
        <summary>Ajustes: devolución {{ manualReturn === '' ? 'según la ciudad' : `${manualReturn} %` }} · {{ city || (risky ? 'con riesgo' : 'ciudades reales') }}</summary>
      <MarketOptions zones />
      <div class="toolbar">
        <label>Devolución de materiales (%)<input v-model.number="manualReturn" type="number" min="0" max="90" step="0.1" placeholder="automática" data-testid="return" /></label>
        <label>Estación (por unidad)<input v-model.number="fee" type="number" min="0" /></label>
        <label>Ciudad
          <select :value="city" data-testid="city" @change="chosen = ($event.target as HTMLSelectElement).value">
            <option value="">La mejor para cada cosa</option>
            <option v-for="c in cities" :key="c" :value="c">{{ c }}</option>
          </select>
        </label>
        <label>Servidor
          <select v-model="region"><option v-for="(name, key) in REGIONS" :key="key" :value="key">{{ name }}</option></select>
        </label>
        <fieldset class="segmented">
          <legend>Cómo vender</legend>
          <button type="button" :aria-pressed="how === 'now'" @click="how = 'now'">Vender ya</button>
          <button type="button" :aria-pressed="how === 'order'" @click="how = 'order'">Publicar orden</button>
        </fieldset>
        <p class="hint wide">
          En blanco se usa la de cada ciudad: 36,7 % donde refina ese recurso y 15,2 % en las demás. Si la tuya es otra, escríbela.
          <template v-if="!city"> «La mejor para cada cosa» supone que puedes comprar y vender en ciudades distintas.</template>
        </p>
      </div>
      </details>

      <component :is="g.key === 'rest' ? 'details' : 'div'" v-for="g in groups" :key="g.key" :class="['group', g.key]">
        <summary v-if="g.key === 'rest'">Los demás ({{ g.items.length }}): mejor crudos o sin comparar</summary>
      <ul class="plans">
        <li v-for="p in g.items" :key="p.id" class="panel" :data-line="p.id">
          <details>
          <summary>
            <img :src="icon(p.id)" alt="" width="48" height="48" loading="lazy" />
            <h3>{{ label(p.id) }} <small>× {{ silver(p.line.qty) }}</small></h3>
            <span v-if="p.plan?.gain !== undefined" class="verdict" :class="{ yes: p.plan.gain > 0 }">
              {{ p.plan.gain > 0 ? `Refina: +${silver(p.plan.gain)}` : 'Vende crudo' }}
            </span>
            <span v-else class="verdict">{{ loading ? '…' : 'No comparable' }}</span>
          </summary>
          <template v-if="p.plan">
            <div class="options">
              <div>
                <span>Crudo</span><strong>{{ silver(p.plan.sellRaw) }}</strong>
                <small :class="{ old: isStale(p.plan.rawSale.date) }">{{ p.plan.rawSale.city }} <ZoneTag :city="p.plan.rawSale.city" /> · {{ age(p.plan.rawSale.date) }}</small>
              </div>
              <div v-if="p.plan.refine !== undefined">
                <span>Refinado</span><strong>{{ silver(p.plan.refine) }}</strong>
                <small :class="{ old: isStale(p.plan.refinedSale!.date) }">{{ p.plan.refinedSale!.city }} <ZoneTag :city="p.plan.refinedSale!.city" /> · {{ age(p.plan.refinedSale!.date) }}</small>
              </div>
            </div>
            <p v-if="p.plan.refine !== undefined" class="steps">
              Obtienes {{ silver(p.plan.output) }} × {{ label(p.recipe!.out) }}<template v-if="p.plan.prevBuy">
                comprando {{ silver(p.plan.prevNeeded) }} × {{ label(p.recipe!.prev!) }} en {{ p.plan.prevBuy.city }}
                a {{ silver(p.plan.prevBuy.price) }} ({{ age(p.plan.prevBuy.date) }})</template><template v-if="p.plan.leftover">;
                sobran {{ silver(p.plan.leftover) }} crudos, ya sumados</template>.
            </p>
            <p v-else class="steps">{{ p.plan.missing.length ? `Falta ${p.plan.missing.join(' y ')}.` : 'La cantidad no alcanza para fabricar una unidad.' }}</p>
          </template>
          <p v-else class="steps">{{ loading ? '…' : p.recipe ? 'Sin precio de venta del crudo.' : 'No tiene receta de refinado.' }}</p>
          </details>
        </li>
      </ul>
      </component>
    </template>
  </div>
</template>
