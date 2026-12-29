/** Onde o mural estava quando uma nota foi aberta, para a volta cair no mesmo lugar. */
export function createWallMemory() {
  let top = 0
  let opened: string | null = null
  return {
    leave: (scroll: number) => {
      top = scroll
    },
    open: (noteId: string) => {
      opened = noteId
    },
    /** Uma vez só: depois disso o mural é de quem está nele. */
    back: () => {
      const place = opened ? { top, noteId: opened } : null
      opened = null
      return place
    },
  }
}
export type WallMemory = ReturnType<typeof createWallMemory>
