import { type Group } from '../types'

/** O nome e a cor de cada grupo, na ordem da legenda. */
export const GROUPS: Record<Group, { name: string; dot: string; ring: string }> = {
  veg: { name: 'Verduras e frutas', dot: 'bg-food-veg', ring: 'border-food-veg' },
  meat: { name: 'Carnes, ovos e leite', dot: 'bg-food-meat', ring: 'border-food-meat' },
  grain: { name: 'Grãos e pães', dot: 'bg-food-grain', ring: 'border-food-grain' },
  other: { name: 'Outros', dot: 'bg-food-other', ring: 'border-food-other' },
}
export const GROUP_ORDER = Object.keys(GROUPS) as Group[]
