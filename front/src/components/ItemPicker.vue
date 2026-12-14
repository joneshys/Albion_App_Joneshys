<script lang="ts">
import { ref as sharedRef } from 'vue'
// El nivel elegido se recuerda entre aperturas.
const tier = sharedRef(4)
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { iconUrl, matches } from '../lib/builds'
import { atTier, categoryLabel, toFamilies, type Family } from '../lib/catalog'
import { SLOT_LABELS, type Item, type Slot } from '../lib/types'

const props = defineProps<{ slot_: Slot; items: Item[] }>()
defineEmits<{ pick: [item: Item]; close: [] }>()

const dialog = ref<HTMLDialogElement>()
const query = ref('')
const category = ref('')

const families = computed(() => toFamilies(props.items.filter((i) => i.slot === props.slot_)))
const categories = computed(() =>
  [...new Set(families.value.map((f) => f.cat).filter(Boolean))].sort((a, b) =>
    categoryLabel(a).localeCompare(categoryLabel(b), 'es'),
  ),
)
const consumable = computed(() => props.slot_ === 'potion' || props.slot_ === 'food')
const found = computed(() =>
  families.value.filter(
    (f) =>
      (!category.value || f.cat === category.value) &&
      (!consumable.value || !tier.value || f.items.some((i) => i.tier === tier.value)) &&
      matches(`${f.name} ${categoryLabel(f.cat)}`, query.value),
  ),
)
const shown = (f: Family) => atTier(f, tier.value || 4)

onMounted(() => {
  // La comida y las pociones no existen en todos los niveles: se muestran todas al abrir.
  if (consumable.value) tier.value = 0
  else if (!tier.value) tier.value = 4
  dialog.value?.showModal()
})
onBeforeUnmount(() => dialog.value?.close())
</script>

<template>
  <dialog
    ref="dialog" class="picker" :aria-label="`Elegir ${SLOT_LABELS[slot_]}`"
    @cancel.prevent="$emit('close')" @click.self="$emit('close')"
  >
    <div class="sheet">
      <header>
        <h2>{{ SLOT_LABELS[slot_] }}</h2>
        <button type="button" aria-label="Cerrar" @click="$emit('close')">✕</button>
      </header>
      <label>Buscar<input v-model="query" type="search" autofocus /></label>
      <div class="row">
        <label class="grow" v-if="categories.length > 1">Tipo
          <select v-model="category" data-testid="category">
            <option value="">Todos</option>
            <option v-for="c in categories" :key="c" :value="c">{{ categoryLabel(c) }}</option>
          </select>
        </label>
        <label>Nivel
          <select v-model.number="tier" data-testid="picker-tier">
            <option v-if="consumable" :value="0">Todos</option>
            <option v-for="t in 8" :key="t" :value="t">T{{ t }}</option>
          </select>
        </label>
      </div>
      <p class="hint" role="status">{{ found.length ? `${found.length} opciones` : 'Sin resultados.' }}</p>
      <ul class="results">
        <li v-for="f in found" :key="f.key">
          <button type="button" class="result" @click="$emit('pick', shown(f))">
            <img :src="iconUrl({ id: shown(f).id, enchant: 0 })" alt="" width="56" height="56" loading="lazy" />
            <span>{{ f.name }}<small>T{{ shown(f).tier }}{{ f.cat ? ` · ${categoryLabel(f.cat)}` : '' }}</small></span>
          </button>
        </li>
      </ul>
    </div>
  </dialog>
</template>
