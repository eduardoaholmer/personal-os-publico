export type Spaces = Map<string, { name: string; css: string; dot: string }>

/** A cor da bolinha: a do espaço, ou neutra para o que não tem um. */
export const tintOf = (spaces: Spaces, workspaceId: string | null) =>
  (workspaceId && spaces.get(workspaceId)?.css) || 'var(--chart-other)'
