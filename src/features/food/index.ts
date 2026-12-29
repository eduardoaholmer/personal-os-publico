/** A tela e a tabela de alimentos vêm em arquivos à parte; aqui fica só o que é leve. */
export const loadFoodPage = () => import('./components/FoodPage')
export { clock as mealTime, whole } from './labels'
export { isOut, type Slot } from './logic'
export { type MealOverview, useMealOverview } from './overview'
