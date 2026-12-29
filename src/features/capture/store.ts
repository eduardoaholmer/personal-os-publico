import { create } from 'zustand'

type CaptureState = {
  open: boolean
  /** O texto que veio de outro app pelo "Compartilhar". */
  shared: string
  openCapture: () => void
  receive: (shared: string) => void
  close: () => void
}

/** Captura rápida aberta ou fechada. Só estado de interface. */
export const useCaptureStore = create<CaptureState>()((set) => ({
  open: false,
  shared: '',
  openCapture: () => set({ open: true, shared: '' }),
  receive: (shared) => set({ open: true, shared }),
  close: () => set({ open: false, shared: '' }),
}))
