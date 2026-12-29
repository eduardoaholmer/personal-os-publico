/** A tela vem num arquivo à parte; aqui fica só o que é leve. */
export const loadIdeasPage = () => import('./components/IdeasPage')
export { IdeaField, Photo } from './components/parts'
export { type IdeaOverview, useIdeaActions, useIdeaMutations, useIdeaOverview, useIdeas } from './hooks'
export { bornText, stageText } from './words'
