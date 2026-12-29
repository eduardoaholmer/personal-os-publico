/**
 * As formas de ver um projeto. A chave é o que vai no endereço (`?ver=`). Código só aparece em quem tem um
 * repositório, ou enquanto se liga um.
 */
export const VIEW_NAMES = {
  quadro: 'Quadro',
  roadmap: 'Roadmap',
  documentos: 'Documentos',
  decisoes: 'Decisões',
  codigo: 'Código',
} as const
export type ViewName = keyof typeof VIEW_NAMES
