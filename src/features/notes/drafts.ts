/**
 * Rascunho da nota no aparelho, gravado a cada tecla (localStorage é síncrono: fechar a aba
 * no meio da digitação não perde texto). Sai quando o servidor confirma o mesmo conteúdo.
 */
export type Draft = { title: string; content: string; savedAt: string }

const key = (id: string) => `personal-os:nota:${id}`

export function readDraft(id: string): Draft | null {
  try {
    const raw = localStorage.getItem(key(id))
    if (!raw) return null
    const draft = JSON.parse(raw) as Partial<Draft>
    if (
      typeof draft.title !== 'string' ||
      typeof draft.content !== 'string' ||
      typeof draft.savedAt !== 'string'
    )
      return null
    return draft as Draft
  } catch {
    return null
  }
}

export function writeDraft(id: string, draft: Omit<Draft, 'savedAt'>, now = new Date()) {
  try {
    localStorage.setItem(key(id), JSON.stringify({ ...draft, savedAt: now.toISOString() }))
    return true
  } catch {
    return false
  }
}

/** Apaga o rascunho só se ele ainda for o que foi salvo (não apaga o que foi digitado depois). */
export function clearDraft(id: string, saved?: Omit<Draft, 'savedAt'>) {
  const draft = readDraft(id)
  if (!draft) return
  if (saved && (draft.title !== saved.title || draft.content !== saved.content)) return
  localStorage.removeItem(key(id))
}

/** O rascunho vale se for mais novo que a versão do servidor e diferente dela. */
export function draftToRestore(
  id: string,
  server: { title: string; content: string; updated_at: string },
): Draft | null {
  const draft = readDraft(id)
  if (!draft) return null
  if (draft.title === server.title && draft.content === server.content) {
    clearDraft(id)
    return null
  }
  return Date.parse(draft.savedAt) > Date.parse(server.updated_at) ? draft : null
}
