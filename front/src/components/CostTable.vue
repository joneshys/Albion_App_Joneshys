<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { age, fetchPrices, REGIONS, summarize, type PriceRow, type Region } from '../lib/prices'
import type { Item } from '../lib/types'

const props = defineProps<{ ids: string[]; catalog: Map<string, Item> }>()

const region = ref<Region>('west')
const rows = ref<PriceRow[] | null>(null)
const loading = ref(false)
const error = ref('')
const summary = computed(() => (rows.value ? summarize(props.ids, rows.value) : null))

let request = 0
watch([() => props.ids.join(), region], () => {
  request++
  rows.value = null
  error.value = ''
  loading.value = false
})

async function load() {
  const current = ++request
  loading.value = true
  error.value = ''
  try {
    const result = await fetchPrices(region.value, props.ids)
    if (current === request) rows.value = result
  } catch (e) {
    if (current === request) error.value = e instanceof Error ? e.message : String(e)
  } finally {
    if (current === request) loading.value = false
  }
}

const itemName = (id: string) => {
  const [base, enchant] = id.split('@')
  const name = props.catalog.get(base)?.name ?? base
  return enchant ? `${name} .${enchant}` : name
}
const silver = (n: number) => n.toLocaleString('es-CO')
</script>

<template>
  <section class="panel">
    <h2>Coste</h2>
    <div class="row">
      <label>Servidor
        <select v-model="region">
          <option v-for="(label, key) in REGIONS" :key="key" :value="key">{{ label }}</option>
        </select>
      </label>
      <button type="button" class="primary" :disabled="!ids.length || loading" @click="load">
        {{ loading ? 'Consultando…' : 'Calcular coste' }}
      </button>
    </div>
    <p v-if="!ids.length">Equipa al menos una pieza.</p>
    <p v-if="error" role="alert" class="error">{{ error }}</p>
    <template v-if="summary">
      <table>
        <thead><tr><th>Ciudad</th><th>Plata</th><th>Dato más viejo</th></tr></thead>
        <tbody>
          <tr v-for="c in summary.cities" :key="c.city" :class="{ best: c.city === summary.bestCity }">
            <td>{{ c.city }}</td>
            <td>
              {{ c.missing === ids.length ? 'Sin datos' : silver(c.total) }}
              <small v-if="c.missing && c.missing < ids.length">incompleto: faltan {{ c.missing }}</small>
            </td>
            <td>{{ age(c.oldest) }}</td>
          </tr>
        </tbody>
      </table>
      <h3>Dónde comprar cada pieza</h3>
      <ul>
        <li v-for="c in summary.cheapest" :key="c.id">
          {{ itemName(c.id) }}:
          <template v-if="c.best">{{ c.best.city }}, {{ silver(c.best.sell_price_min) }} ({{ age(c.best.sell_price_min_date) }})</template>
          <template v-else>sin datos</template>
        </li>
      </ul>
    </template>
  </section>
</template>
