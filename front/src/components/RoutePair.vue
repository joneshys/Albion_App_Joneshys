<script setup lang="ts">
import { computed } from 'vue'
import { route } from '../lib/zones'

const props = defineProps<{ from: string; to: string }>()
const options = computed(() => route(props.from, props.to))
const danger = (red: number, yellow: number) =>
  [red && `${red} ${red === 1 ? 'rojo' : 'rojos'}`, yellow && `${yellow} ${yellow === 1 ? 'amarillo' : 'amarillos'}`].filter(Boolean).join(' y ') || 'todo azul'
</script>

<template>
  <p v-if="from === 'Brecilien' || to === 'Brecilien'" class="hint">
    Brecilien no tiene ruta fija: se entra por las brumas o los caminos de Avalon, que cambian.
  </p>
  <div v-else-if="options.length" class="routes">
    <details v-for="o in options" :key="o.key" :data-route="o.key">
      <summary><b>{{ o.title }}</b>: {{ o.maps }} mapas, {{ danger(o.red, o.yellow) }}</summary>
      <ol>
        <li v-for="(s, i) in o.steps" :key="i" :class="s.color">{{ s.name }}<span class="sr-only"> ({{ s.color }})</span></li>
      </ol>
    </details>
  </div>
</template>
