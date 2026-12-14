<script setup lang="ts">
import { computed } from 'vue'
import { iconUrl } from '../lib/builds'
import { priceKey, type Volume } from '../lib/history'
import { REFINE_CITY, resourceOf, returnRate, type RefineTip } from '../lib/refinadvice'
import { CITY_COLORS, RESOURCES } from '../lib/resources'
import { focusPoints } from '../lib/settings'

const props = defineProps<{ tips: RefineTip[]; history: Volume }>()
defineEmits<{ done: [tip: RefineTip] }>()
const average = (t: RefineTip) => props.history.get(priceKey(t.recipe.out, t.plan.refinedSale!.city))

const yes = computed(() => props.tips.filter((t) => t.worth))
const no = computed(() => props.tips.filter((t) => !t.worth).sort((a, b) => a.gain - b.gain))
const cities = computed(() =>
  Object.values(REFINE_CITY)
    .map((city) => {
      const list = yes.value.filter((t) => t.city === city)
      return { city, list, gain: list.reduce((sum, t) => sum + t.gain, 0) }
    })
    .filter((c) => c.list.length)
    .sort((a, b) => b.gain - a.gain),
)
const gain = computed(() => yes.value.reduce((sum, t) => sum + t.gain, 0))
const spent = computed(() => yes.value.reduce((sum, t) => sum + t.spent, 0))
const focusGain = computed(() => yes.value.reduce((sum, t) => sum + t.focusGain, 0))

function name(id: string) {
  const match = /^T(\d)_([A-Z]+?)(?:_LEVEL(\d)@\d)?$/.exec(id)!
  const r = Object.values(RESOURCES).find((x) => x.rawId === match[2] || x.refinedId === match[2])!
  return `${r.rawId === match[2] ? r.raw : r.refined} T${match[1]}${match[3] ? `.${match[3]}` : ''}`
}
const icon = (key: string) => {
  const [id, enchant] = key.split('@')
  return iconUrl({ id, enchant: Number(enchant ?? 0) })
}
const rate = (t: RefineTip, focused: boolean) => returnRate(t.id, t.city, focused).toLocaleString('es-CO')
const silver = (n: number) => n.toLocaleString('es-CO')
</script>

<template>
  <section class="refine-tips" aria-label="Refinado de tu inventario">
    <h3 class="part">Refinar <span v-if="yes.length" class="up">+{{ silver(gain) }}</span></h3>
    <label class="points">Foco que tengo
      <input v-model.number="focusPoints" type="number" inputmode="numeric" min="0" max="30000" step="500" placeholder="0" data-testid="focus" />
    </label>
    <p v-if="spent" class="hint" data-testid="focus-use">
      Usas {{ silver(spent) }} de foco donde más rinde y ganas <b class="up">+{{ silver(focusGain) }}</b> (ya incluido).
    </p>
    <p v-if="!yes.length" class="panel" data-testid="no-refine">Hoy no conviene refinar nada de lo que tienes: véndelo tal cual.</p>

    <details v-for="c in cities" :key="c.city" class="panel refine-city" :data-refine="c.city">
      <summary>
        <div>
          <small>Refina en</small>
          <h4><i :style="{ background: CITY_COLORS[c.city] }" />{{ c.city }}</h4>
        </div>
        <strong class="up">+{{ silver(c.gain) }}</strong>
      </summary>
      <ul>
        <li v-for="t in c.list" :key="t.id">
          <details class="tip">
          <summary class="title">
            <img :src="icon(t.id)" alt="" width="32" height="32" loading="lazy" />
            <strong>{{ silver(t.qty) }} {{ name(t.id) }} → {{ silver(t.plan.output) }} {{ name(t.recipe.out) }}</strong>
            <b class="up">+{{ silver(t.gain) }}</b>
          </summary>
          <ol>
            <li v-if="t.recipe.prev">
              Pon {{ silver(t.plan.prevNeeded) }} {{ name(t.recipe.prev) }}:
              {{ [
                t.use && `${silver(t.use)} tuyas`,
                t.made && `${silver(t.made)} de las que acabas de refinar`,
                t.buy && `compra ${silver(t.buy)} a ${silver(t.plan.prevBuy!.price)} en ${t.plan.prevBuy!.city}`,
              ].filter(Boolean).join(', ') }}.
            </li>
            <li v-if="t.focused" class="with-focus">
              Con concentración: fabrica {{ silver(t.focused) }} ({{ silver(t.spent) }} de foco, {{ rate(t, true) }} % de devolución), +{{ silver(t.focusGain) }}.
            </li>
            <li v-if="t.plan.crafts > t.focused">
              {{ t.focused ? `Sin foco: las otras ${silver(t.plan.crafts - t.focused)}` : 'Refina' }} con {{ rate(t, false) }} % de devolución.
            </li>
            <li v-if="t.keep">Guarda {{ silver(t.keep) }} para refinar el nivel siguiente.</li>
            <li v-if="t.plan.output > t.keep">
              {{ t.how === 'now' ? 'Vende ya' : 'Publica orden' }}{{ t.keep ? ` las otras ${silver(t.plan.output - t.keep)}` : '' }} en
              <b><i :style="{ background: CITY_COLORS[t.plan.refinedSale!.city] }" />{{ t.plan.refinedSale!.city }}</b>
              a {{ silver(t.plan.refinedSale!.price) }}.
              <small v-if="average(t)" :class="{ old: t.how === 'order' && t.plan.refinedSale!.price > average(t)! * 1.2 }">
                Media de 7 días: {{ silver(average(t)!) }}.
              </small>
            </li>
          </ol>
          <p class="outcome">Entran <b>{{ silver(t.money) }}</b> · ganas <b class="up">+{{ silver(t.gain) }}</b> frente a venderlo crudo</p>
          <button type="button" class="done" :data-refined="t.id" @click="$emit('done', t)">Ya lo refiné</button>
          </details>
        </li>
      </ul>
    </details>

    <details v-if="no.length" class="panel">
      <summary>No refines ({{ no.length }}): pierdes o ganas muy poco</summary>
      <ul class="skip">
        <li v-for="t in no" :key="t.id">
          <span>{{ name(t.id) }} × {{ silver(t.qty) }}</span>
          <b :class="t.gain < 0 ? 'down' : ''">{{ t.gain > 0 ? '+' : '' }}{{ silver(t.gain) }}</b>
        </li>
      </ul>
    </details>
  </section>
</template>
