export const SLOT_LABELS = {
  main: 'Arma', off: 'Mano secundaria', head: 'Cabeza', armor: 'Pecho',
  shoes: 'Botas', cape: 'Capa', potion: 'Poción', food: 'Comida',
} as const

export const ACTIVITIES = {
  solo: 'Solo', grupo: 'Grupo pequeño', zvz: 'ZvZ', pve: 'PvE', recoleccion: 'Recolección',
} as const

export type Slot = keyof typeof SLOT_LABELS
export type Activity = keyof typeof ACTIVITIES

export interface Item { id: string; slot: Slot; tier: number; name: string; twoHand: boolean; cat?: string }
export interface Piece { id: string; enchant: number }
export interface Build {
  id: string
  name: string
  activity: Activity
  notes: string
  slots: Partial<Record<Slot, Piece>>
}
