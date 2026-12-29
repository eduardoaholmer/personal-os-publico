import { create } from 'zustand'

type PaletteState = {
  open: boolean
  openPalette: () => void
  toggle: () => void
  close: () => void
}

/** Command palette (⌘K) aberta ou fechada. Só estado de interface. */
export const usePaletteStore = create<PaletteState>()((set) => ({
  open: false,
  openPalette: () => set({ open: true }),
  toggle: () => set((s) => ({ open: !s.open })),
  close: () => set({ open: false }),
}))

const RECENT_KEY = 'personal-os:recentes'

/** Últimos itens abertos pelo ⌘K (só ids, no aparelho). */
export function readRecent(): string[] {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]')
    return Array.isArray(list) ? list.filter((x): x is string => typeof x === 'string') : []
  } catch {
    return []
  }
}

export function pushRecent(id: string) {
  const next = [id, ...readRecent().filter((x) => x !== id)].slice(0, 5)
  localStorage.setItem(RECENT_KEY, JSON.stringify(next))
}
