import { create } from 'zustand'
import { persist } from 'zustand/middleware'

type HiddenState = { hidden: boolean; toggle: () => void }

/** "Esconder valores" fica ligado neste aparelho até a pessoa desligar. */
export const useHiddenValues = create<HiddenState>()(
  persist((set) => ({ hidden: false, toggle: () => set((s) => ({ hidden: !s.hidden })) }), {
    name: 'personal-os:finance-hidden',
  }),
)
