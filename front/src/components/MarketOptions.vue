<script setup lang="ts">
import { premiumAccount, risky, salesTax, SETUP_FEE } from '../lib/settings'

defineProps<{ zones?: boolean }>()
</script>

<template>
  <div class="market">
    <fieldset v-if="zones" class="segmented">
      <legend>Hasta dónde viajo</legend>
      <button type="button" :aria-pressed="!risky" @click="risky = false">Ciudades reales</button>
      <button type="button" :aria-pressed="risky" @click="risky = true">Con roja y brumas</button>
    </fieldset>
    <label class="check"><input v-model="premiumAccount" type="checkbox" data-testid="premium-account" /> Tengo premium</label>
    <p class="hint">Ya descontado: {{ salesTax }} % al vender y {{ SETUP_FEE.toLocaleString('es-CO') }} % al publicar una orden.</p>
  </div>
</template>
