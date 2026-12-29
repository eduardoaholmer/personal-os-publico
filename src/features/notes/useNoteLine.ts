import { useEffect, useRef, useState } from 'react'

import { useOnLeave } from '@/lib/useOnLeave'

import { clearDraft, readDraft, writeDraft } from './drafts'
import { useNoteMutations } from './hooks'
import { noteLine, withLine } from './line'
import { type Note } from './types'

const SAVE_AFTER_MS = 700

/** O que ficou no aparelho sem subir. Se a nota mudou depois disso, vale a nota. */
function leftover(key: string, note: Note | undefined): string | null {
  const draft = readDraft(key)
  if (!draft) return null
  if (!note || Date.parse(draft.savedAt) > Date.parse(note.updated_at)) return draft.content
  clearDraft(key)
  return null
}

type Options = {
  /** O nome da nota. É por ele que ela é achada: uma por título. */
  title: string
  /** A nota que já existe com esse nome. As notas precisam ter carregado antes. */
  note: Note | undefined
  /** Onde a nota nasce, na primeira letra. */
  workspaceId: string | undefined
}

/**
 * A primeira linha de uma nota, escrita fora da página dela. A nota nasce quando há o que guardar, o
 * resto dela fica como está, e o que ainda não foi salvo volta se a aba fechar no meio da frase.
 */
export function useNoteLine({ title, note, workspaceId }: Options) {
  const { create, update } = useNoteMutations()
  const saved = noteLine(note?.content ?? '')
  const draftKey = `linha:${title}`
  const [typed, setTyped] = useState<string | null>(() => leftover(draftKey, note))
  /** O que falta gravar, e a nota que acabou de nascer enquanto a lista não a mostra. */
  const waiting = useRef<string | null>(typed)
  const born = useRef<string | null>(null)
  const timer = useRef(0)

  function flush() {
    window.clearTimeout(timer.current)
    const text = waiting.current
    if (text === null) return
    const id = note?.id ?? born.current
    if (!id && !text.trim()) {
      waiting.current = null
      return clearDraft(draftKey)
    }
    if (!id && !workspaceId) return
    waiting.current = null
    const content = withLine(note?.content ?? '', text)
    const done = { onSuccess: () => clearDraft(draftKey, { title, content: text }) }
    if (id) {
      if (content !== note?.content) update.mutate({ id, patch: { content } }, done)
      else clearDraft(draftKey)
    } else {
      born.current = crypto.randomUUID()
      create.mutate({ id: born.current, workspace_id: workspaceId as string, title, content }, done)
    }
  }

  /** Terminou de escrever. Uma nota que ficou sem nada dentro não precisa existir. */
  function finish() {
    flush()
    const id = note?.id ?? born.current
    if (typed === null || typed.trim() || !id) return
    if (withLine(note?.content ?? '', '') || note?.favorite || note?.tags.length) return
    born.current = null
    update.mutate({ id, patch: { deleted_at: new Date().toISOString() } })
  }

  function write(value: string) {
    // É uma linha: o que vem colado em várias vira uma só.
    const text = value.replace(/\s*\n\s*/g, ' ')
    setTyped(text)
    waiting.current = text
    writeDraft(draftKey, { title, content: text })
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => latest.current(), SAVE_AFTER_MS)
  }

  const latest = useRef(flush)
  useEffect(() => {
    latest.current = flush
  })
  // O rascunho que sobrou da última vez sobe assim que a nota (ou o espaço dela) é conhecida.
  const ready = Boolean(note ?? workspaceId)
  useEffect(() => {
    if (ready) latest.current()
    const onHide = () => {
      if (document.visibilityState === 'hidden') latest.current()
    }
    document.addEventListener('visibilitychange', onHide)
    return () => document.removeEventListener('visibilitychange', onHide)
  }, [ready])
  useOnLeave(flush)

  return {
    text: typed ?? saved.text,
    /** Tem formatação ou link: só a página da nota mexe nela sem perder isso. */
    locked: typed === null && !saved.plain,
    write,
    finish,
  }
}
