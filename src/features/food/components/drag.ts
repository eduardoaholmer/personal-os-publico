import { type Slot } from '../logic'

/** Onde soltar um prato ou uma refeição. */
export const slotKey = (slot: Slot) => `${slot.day}|${slot.meal.id}`
export type FoodDrag = { dishId: string; name: string } | { slot: Slot; name: string }
