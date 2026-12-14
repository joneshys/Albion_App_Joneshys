import { computed, ref, watch } from 'vue'

const saved = (key: string) => {
  const value = ref(globalThis.localStorage?.getItem(key) === '1')
  watch(value, (on) => localStorage.setItem(key, on ? '1' : '0'), { flush: 'sync' })
  return value
}

/** El jugador tiene premium. */
export const premiumAccount = saved('forja.premium')
/** El jugador acepta ir a zona roja y brumas. */
export const risky = saved('forja.risky')

/** Ciudad donde está el jugador, para mostrarle la ruta. */
export const origin = ref(globalThis.localStorage?.getItem('forja.origin') ?? '')
watch(origin, (city) => localStorage.setItem('forja.origin', city), { flush: 'sync' })

/** Refinado: devolución escrita a mano (vacía: la de la ciudad), concentración y coste de estación. */
export const manualReturn = ref<number | ''>('')
/** Puntos de concentración que tiene el jugador para repartir. */
export const focusPoints = ref<number | ''>(Number(globalThis.localStorage?.getItem('forja.focus')) || '')
watch(focusPoints, (points) => localStorage.setItem('forja.focus', String(points)), { flush: 'sync' })
export const fee = ref(0)

/** Comisión por publicar una orden, en porcentaje. */
export const SETUP_FEE = 2.5
/** Impuesto por venta, en porcentaje. */
export const salesTax = computed(() => (premiumAccount.value ? 4 : 8))
