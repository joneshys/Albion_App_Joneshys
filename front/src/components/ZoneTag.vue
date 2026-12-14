<script setup lang="ts">
import { computed } from 'vue'
import { ZONES, zoneOf } from '../lib/zones'

const props = defineProps<{ city: string }>()
const zone = computed(() => zoneOf(props.city))
</script>

<template>
  <span :class="['zone', zone]" :title="ZONES[zone].rule">{{ ZONES[zone].tag }}</span>
</template>
