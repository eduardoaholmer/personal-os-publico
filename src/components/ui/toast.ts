import { create } from 'zustand'

export type ToastAction = { label: string; onClick: () => void }
export type Toast = {
  id: string
  message: string
  /** Complemento em cinza depois da mensagem ("Trabalho · amanhã · 10:00"). */
  detail?: string
  /** "success" mostra o ✓ verde do desenho. */
  tone?: 'neutral' | 'success'
  actions: ToastAction[]
  duration: number
}

export type ToastInput = {
  message: string
  detail?: string
  tone?: Toast['tone']
  /** Atalho para uma ação só. */
  action?: ToastAction
  actions?: ToastAction[]
  duration?: number
}

type ToastState = {
  toasts: Toast[]
  show: (toast: ToastInput) => string
  dismiss: (id: string) => void
}

/** Avisos curtos ("Tarefa concluída · Desfazer"). Só estado de interface. */
export const useToastStore = create<ToastState>()((set) => ({
  toasts: [],
  show: ({ message, detail, tone = 'neutral', action, actions, duration = 6000 }) => {
    const id = crypto.randomUUID()
    // Um aviso por vez: o novo substitui o anterior.
    set({ toasts: [{ id, message, detail, tone, actions: actions ?? (action ? [action] : []), duration }] })
    return id
  },
  dismiss: (id) => set((state) => ({ toasts: state.toasts.filter((t) => t.id !== id) })),
}))

export const toast = (input: ToastInput) => useToastStore.getState().show(input)

/** No celular o aviso ficaria em cima do painel que abre. */
export const clearToasts = () => useToastStore.setState({ toasts: [] })
