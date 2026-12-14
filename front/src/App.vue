<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { RESOURCES, type ResourceKey } from './lib/resources'
import BuildsView from './views/BuildsView.vue'
import DashboardView from './views/DashboardView.vue'
import InventoryView from './views/InventoryView.vue'
import RefineView from './views/RefineView.vue'
import ResourcesView from './views/ResourcesView.vue'

const SECTIONS = { inicio: 'Panel', recursos: 'Recursos', inventario: 'Inventario', refinar: 'Refinar', builds: 'Builds' } as const

// Trazos de 24×24, uno por sección.
const ICONS: Record<keyof typeof SECTIONS, string> = {
  inicio: 'M4 13h7V4H4zM13 20h7v-9h-7zM13 4v5h7V4zM4 20h7v-5H4z',
  recursos: 'M12 3 3 8l9 5 9-5zM3 12l9 5 9-5M3 16l9 5 9-5',
  inventario: 'M4 8h16l-1 12H5zM9 8V6a3 3 0 0 1 6 0v2',
  refinar: 'M12 3c2 4 6 5 6 10a6 6 0 0 1-12 0c0-3 2-4 3-6 1 2 2 3 3 3 1-2 0-4 0-7z',
  builds: 'M14 4l6 6-3 3-2-2-7 7-3-3 7-7-2-2z',
}

const hash = ref(location.hash)
const sync = () => (hash.value = location.hash)
addEventListener('hashchange', sync)
onBeforeUnmount(() => removeEventListener('hashchange', sync))

// Dirección: #recursos/<recurso>/<refinado 0|1>/<encantamiento>
const parts = computed(() => hash.value.slice(1).split('/'))
const view = computed(() => (Object.hasOwn(SECTIONS, parts.value[0]) ? parts.value[0] : 'inicio'))
// Builds descarga su catálogo: no se monta hasta que se visita.
const seenBuilds = ref(false)
watch(view, (now) => {
  seenBuilds.value ||= now === 'builds'
  document.title = `${SECTIONS[now as keyof typeof SECTIONS]} · Forja`
}, { immediate: true })
const initial = computed(() => {
  const [, resource = '', refined, enchant] = parts.value
  if (!Object.hasOwn(RESOURCES, resource)) return undefined
  return { resource: resource as ResourceKey, refined: refined === '1', enchant: Number(enchant) || 0 }
})
</script>

<template>
  <header class="topbar">
    <h1>Forja</h1>
    <nav aria-label="Secciones">
      <a v-for="(label, key) in SECTIONS" :key="key" :href="`#${key}`" :aria-current="view === key ? 'page' : undefined">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path :d="ICONS[key]" /></svg>{{ label }}
      </a>
    </nav>
  </header>
  <main>
    <DashboardView v-if="view === 'inicio'" />
    <ResourcesView v-else-if="view === 'recursos'" :key="hash" :initial="initial" />
    <InventoryView v-else-if="view === 'inventario'" />
    <RefineView v-else-if="view === 'refinar'" />
    <!-- v-show conserva el borrador al cambiar de pestaña -->
    <div v-if="seenBuilds" v-show="view === 'builds'"><BuildsView /></div>
  </main>
</template>
