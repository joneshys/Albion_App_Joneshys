<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import CostTable from '../components/CostTable.vue'
import ItemPicker from '../components/ItemPicker.vue'
import { equip, filterBuilds, iconUrl, loadBuilds, newBuild, parseBuilds, pieceKey, saveBuilds, upsert } from '../lib/builds'
import { maxEnchant, toFamilies } from '../lib/catalog'
import { ACTIVITIES, SLOT_LABELS, type Build, type Item, type Slot } from '../lib/types'

const items = ref<Item[]>([])
const loading = ref(true)
const error = ref('')
const notice = ref('')
const builds = ref<Build[]>(loadBuilds())
const draft = ref<Build>(newBuild())
const picking = ref<Slot | null>(null)
const activity = ref('')
const query = ref('')

const catalog = computed(() => new Map(items.value.map((i) => [i.id, i])))
const visible = computed(() => filterBuilds(builds.value, activity.value, query.value, catalog.value))
const ids = computed(() => Object.values(draft.value.slots).map(pieceKey))
const familyOf = computed(() => new Map(toFamilies(items.value).flatMap((f) => f.items.map((i) => [i.id, f]))))
const equipped = (slot: Slot) => catalog.value.get(draft.value.slots[slot]?.id ?? '')
const enchants = (slot: Slot) => {
  const item = equipped(slot)
  return Array.from({ length: (item ? maxEnchant(item) : 0) + 1 }, (_, i) => i)
}
const twoHand = computed(() => !!catalog.value.get(draft.value.slots.main?.id ?? '')?.twoHand)

onMounted(async () => {
  try {
    const response = await fetch('/catalog.json')
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    items.value = await response.json()
  } catch {
    error.value = 'No se pudo cargar el catálogo. Ejecuta «npm run catalog» y recarga.'
  } finally {
    loading.value = false
  }
})

const copy = (b: Build): Build => JSON.parse(JSON.stringify(b))

function persist(next: Build[], message: string) {
  builds.value = next
  notice.value = saveBuilds(next) ? message : 'El navegador no permitió guardar. Exporta tus builds.'
}

function save() {
  const build = { ...copy(draft.value), name: draft.value.name.trim() || 'Sin nombre' }
  draft.value = build
  persist(upsert(builds.value, [copy(build)]), 'Build guardada.')
}

function remove(build: Build) {
  if (!confirm(`¿Borrar «${build.name}»?`)) return
  persist(builds.value.filter((b) => b.id !== build.id), 'Build borrada.')
  if (draft.value.id === build.id) draft.value = newBuild()
}

function pick(item: Item) {
  draft.value = equip(draft.value, item, catalog.value)
  picking.value = null
}

function setTier(slot: Slot, event: Event) {
  const id = (event.target as HTMLSelectElement).value
  const item = catalog.value.get(id)
  if (item) draft.value = equip(draft.value, item, catalog.value)
}

function unequip(slot: Slot) {
  delete draft.value.slots[slot]
}

function exportBuilds() {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([JSON.stringify(builds.value, null, 2)], { type: 'application/json' }))
  link.download = 'forja-builds.json'
  link.click()
  URL.revokeObjectURL(link.href)
}

async function importBuilds(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  try {
    if (file.size > 1_000_000) throw new Error('El archivo es demasiado grande')
    const incoming = parseBuilds(await file.text())
    persist(upsert(builds.value, incoming), `Importadas: ${incoming.length}.`)
  } catch (e) {
    notice.value = `No se importó. ${e instanceof Error ? e.message : ''}`
  }
  input.value = ''
}

// Silueta de cada ranura vacía, en trazos de 24×24.
const SLOT_ICONS: Record<Slot, string> = {
  main: 'M14.5 3H21v6.500L9.500 21l-6.500-6.500zM5 13l6 6',
  off: 'M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z',
  head: 'M5 20v-8a7 7 0 0 1 14 0v8h-4v-6H9v6z',
  armor: 'M8 4 3 7l2 5 2-1v9h10v-9l2 1 2-5-5-3c-1 3-7 3-8 0z',
  shoes: 'M8 3h6v10l6 3v5H6v-7z',
  cape: 'M9 3h6l5 18-8-3-8 3z',
  potion: 'M10 3h4M11 3v6l-5 8a3 3 0 0 0 2.500 4h7a3 3 0 0 0 2.500-4l-5-8V3M8 16h8',
  food: 'M7 3v7a2 2 0 0 0 4 0V3M9 3v18M17 3c-3 2-3 8 0 10v8',
}
</script>

<template>
  <p v-if="loading">Cargando catálogo…</p>
  <p v-if="error" role="alert" class="error">{{ error }}</p>
  <p role="status" class="notice">{{ notice }}</p>

  <div class="layout">
    <section class="panel">
      <h2>Mis builds</h2>
      <div v-if="builds.length" class="row">
        <label>Actividad
          <select v-model="activity">
            <option value="">Todas</option>
            <option v-for="(label, key) in ACTIVITIES" :key="key" :value="key">{{ label }}</option>
          </select>
        </label>
        <label class="grow">Nombre o pieza<input v-model="query" type="search" data-testid="build-search" /></label>
      </div>
      <p v-if="!builds.length">Aún no tienes builds. Arma la primera y guárdala.</p>
      <p v-else-if="!visible.length">Sin resultados con esos filtros.</p>
      <ul class="list">
        <li v-for="b in visible" :key="b.id" class="row">
          <button type="button" class="grow open" @click="draft = copy(b)">
            {{ b.name }} <small>{{ ACTIVITIES[b.activity] }}</small>
          </button>
          <button type="button" :aria-label="`Borrar ${b.name}`" @click="remove(b)">✕</button>
        </li>
      </ul>
      <div class="row">
        <button type="button" @click="draft = newBuild()">Nueva</button>
        <button type="button" :disabled="!builds.length" @click="exportBuilds">Exportar</button>
        <label class="file">Importar<input type="file" accept="application/json,.json" @change="importBuilds" /></label>
      </div>
    </section>

    <form class="panel" @submit.prevent="save">
      <h2>Editor</h2>
      <div class="row">
        <label class="grow">Nombre<input v-model="draft.name" maxlength="80" /></label>
        <label>Tipo
          <select v-model="draft.activity">
            <option v-for="(label, key) in ACTIVITIES" :key="key" :value="key">{{ label }}</option>
          </select>
        </label>
      </div>

      <div class="slots">
        <div v-for="(label, slot) in SLOT_LABELS" :key="slot" class="slot">
          <button type="button" class="tile" :data-slot="slot" :disabled="slot === 'off' && twoHand" @click="picking = slot">
            <template v-if="draft.slots[slot]">
              <img :src="iconUrl(draft.slots[slot]!)" alt="" width="64" height="64" />
              <span>{{ familyOf.get(draft.slots[slot]!.id)?.name ?? draft.slots[slot]!.id }}</span>
            </template>
            <template v-else>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path :d="SLOT_ICONS[slot]" /></svg>
              <span>{{ slot === 'off' && twoHand ? 'Arma a dos manos' : label }}</span>
            </template>
          </button>
          <div v-if="draft.slots[slot]" class="controls">
            <select
              v-if="(familyOf.get(draft.slots[slot]!.id)?.items.length ?? 0) > 1"
              :value="draft.slots[slot]!.id" :aria-label="`Nivel de ${label}`" @change="setTier(slot, $event)"
            >
              <option v-for="i in familyOf.get(draft.slots[slot]!.id)!.items" :key="i.id" :value="i.id">T{{ i.tier }}</option>
            </select>
            <select
              v-model.number="draft.slots[slot]!.enchant" :aria-label="`Encantamiento de ${label}`"
              :disabled="enchants(slot).length === 1"
            >
              <option v-for="e in enchants(slot)" :key="e" :value="e">.{{ e }}</option>
            </select>
            <button type="button" :aria-label="`Quitar ${label}`" @click="unequip(slot)">✕</button>
          </div>
        </div>
      </div>

      <label>Notas<textarea v-model="draft.notes" rows="4" maxlength="2000" /></label>
      <button type="submit" class="primary">Guardar build</button>
    </form>

    <ItemPicker v-if="picking" :key="picking" :slot_="picking" :items="items" @pick="pick" @close="picking = null" />
    <CostTable :ids="ids" :catalog="catalog" />
  </div>
</template>
