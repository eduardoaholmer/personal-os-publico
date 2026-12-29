import { Extension } from '@tiptap/core'
import { TaskItem } from '@tiptap/extension-list'
import { type Node as DocNode } from '@tiptap/pm/model'
import { type EditorState, Plugin, type Transaction } from '@tiptap/pm/state'

import { linkHref, parseHref } from './links'
import { type DueLook } from './wall'

/** O que o item mostra: a caixa dele ou, se é uma tarefa, a marca e o prazo dela. */
export type ItemLook =
  | { kind: 'note'; done: boolean }
  | { kind: 'task'; done: boolean; taskId: string; due: DueLook }
  /** Aponta para uma tarefa que ainda não carregou. */
  | { kind: 'unknown'; done: boolean }

/** O que o item pede à tela, que é quem sabe das tarefas. */
export type ItemActions = {
  look: (taskId: string | null, checked: boolean) => ItemLook
  onCheck: (pos: number, checked: boolean) => void
  onTurn: (pos: number) => void
  onWhen: (taskId: string, from: HTMLElement) => void
}

/** A ponte entre o editor, criado uma vez, e a tela, que muda a cada desenho. */
export function createItemPort() {
  let actions: ItemActions = {
    look: (_taskId, done) => ({ kind: 'note', done }),
    onCheck: () => {},
    onTurn: () => {},
    onWhen: () => {},
  }
  const painters = new Set<() => void>()
  return {
    ask: () => actions,
    connect: (next: ItemActions) => {
      actions = next
    },
    /** Uma tarefa mudou em outro lugar: os itens se redesenham. */
    repaint: () => painters.forEach((paint) => paint()),
    onRepaint: (paint: () => void) => {
      painters.add(paint)
      return () => painters.delete(paint)
    },
  }
}
export type ItemPort = ReturnType<typeof createItemPort>

const hrefOf = (node: DocNode): string | undefined =>
  node.marks.find((mark) => mark.type.name === 'link')?.attrs.href as string | undefined

/** A tarefa que o item é: o link dela vem antes de qualquer texto solto. */
export function taskOfItem(item: DocNode): string | null {
  const line = item.firstChild
  for (let i = 0; line && i < line.childCount; i += 1) {
    const part = line.child(i)
    const href = hrefOf(part)
    const ref = parseHref(href)
    if (ref?.type === 'task') return ref.id
    if (!href && part.text?.trim()) return null
  }
  return null
}

export const textOfItem = (item: DocNode): string =>
  (item.firstChild?.textBetween(0, item.firstChild.content.size, ' ', ' ') ?? '').replace(/\s+/g, ' ').trim()

/** O trecho da linha que vira a tarefa: o primeiro texto que ainda não é link. */
function freeRange(line: DocNode, dead: string | null): { from: number; to: number } {
  let from = -1
  let to = -1
  let at = 0
  for (let i = 0; i < line.childCount; i += 1) {
    const part = line.child(i)
    const href = hrefOf(part)
    const linked = Boolean(href) && !(dead && href === linkHref('task', dead))
    const text = part.text ?? ''
    if (from >= 0 && (linked || !part.isText)) break
    if (!linked && text.trim()) {
      if (from < 0) from = at + text.length - text.trimStart().length
      to = at + text.trimEnd().length
    }
    at += part.nodeSize
  }
  return from < 0 ? { from: 0, to: line.content.size } : { from, to }
}

/** Todos os itens de marcar do documento, com a posição de cada um. */
export function itemsIn(doc: DocNode): { pos: number; node: DocNode }[] {
  const items: { pos: number; node: DocNode }[] = []
  doc.descendants((node, pos) => {
    if (node.type.name === 'taskItem') items.push({ pos, node })
  })
  return items
}

/** O texto do item vira o link da tarefa. */
export function linkItems(state: EditorState, items: { pos: number; taskId: string }[]): Transaction {
  const { tr, schema } = state
  const { link, code } = schema.marks
  for (const { pos, taskId } of items) {
    const item = state.doc.nodeAt(pos)
    const line = item?.firstChild
    if (!item || !line || !link) continue
    const range = freeRange(line, taskOfItem(item))
    // +2: a entrada do item e a do parágrafo.
    const [from, to] = [pos + 2 + range.from, pos + 2 + range.to]
    if (code) tr.removeMark(from, to, code)
    tr.removeMark(from, to, link).addMark(from, to, link.create({ href: linkHref('task', taskId) }))
  }
  return tr
}

export function unlinkTasks(state: EditorState, taskIds: string[]): Transaction {
  const gone = new Set(taskIds.map((id) => linkHref('task', id)))
  const { tr } = state
  state.doc.descendants((node, pos) => {
    for (const mark of node.marks)
      if (mark.type.name === 'link' && gone.has(mark.attrs.href as string))
        tr.removeMark(pos, pos + node.nodeSize, mark)
  })
  return tr
}

/** Dividir um item em dois (ou colar uma cópia) não faz a mesma tarefa aparecer duas vezes. */
export const OneItemPerTask = Extension.create({
  name: 'oneItemPerTask',
  addProseMirrorPlugins: () => [
    new Plugin({
      appendTransaction: (transactions, _before, state) => {
        if (!transactions.some((transaction) => transaction.docChanged)) return null
        const seen = new Set<string>()
        const { tr } = state
        for (const { pos, node } of itemsIn(state.doc)) {
          const taskId = taskOfItem(node)
          if (!taskId) continue
          if (!seen.has(taskId)) seen.add(taskId)
          else
            node.firstChild?.forEach((part, at) => {
              const from = pos + 2 + at
              const mark = part.marks.find((m) => m.attrs.href === linkHref('task', taskId))
              if (mark) tr.removeMark(from, from + part.nodeSize, mark)
            })
        }
        return tr.docChanged ? tr : null
      },
    }),
  ],
})

const TURN_ICON =
  '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 8.5v7M8.5 12h7"/></svg>'

/** O item de marcar: quadrado quando existe só na nota, redondo quando é uma tarefa. */
export const checkItem = (port: ItemPort) =>
  TaskItem.extend({
    addNodeView() {
      return ({ node, getPos }) => {
        let current = node
        let shown = ''
        const dom = document.createElement('li')
        const box = document.createElement('span')
        const check = document.createElement('input')
        const contentDOM = document.createElement('div')
        const side = document.createElement('button')
        box.className = 'note-check'
        box.setAttribute('contenteditable', 'false')
        check.type = 'checkbox'
        side.type = 'button'
        side.setAttribute('contenteditable', 'false')
        box.append(check)
        dom.append(box, contentDOM, side)

        const at = (run: (pos: number) => void) => {
          const pos = getPos()
          if (pos !== undefined) run(pos)
        }
        const paint = () => {
          const text = textOfItem(current)
          const look = port.ask().look(taskOfItem(current), Boolean(current.attrs.checked))
          check.checked = look.done
          const key = JSON.stringify([text, look])
          if (key === shown) return
          shown = key
          const isTask = look.kind !== 'note'
          dom.dataset.checked = String(look.done)
          dom.toggleAttribute('data-task', isTask)
          check.setAttribute(
            'aria-label',
            `${look.done ? 'Reabrir' : 'Concluir'}${isTask ? ' a tarefa' : ''}: ${text || 'item em branco'}`,
          )
          if (look.kind === 'task') {
            const { due } = look
            side.className = 'note-due'
            side.dataset.tone = due.tone
            side.textContent = due.text
            side.setAttribute('aria-label', `Prazo: ${due.text.replace(/^! /, 'atrasada, ')}. ${text}`)
            side.hidden = false
            side.disabled = look.done
          } else {
            side.className = 'note-turn'
            delete side.dataset.tone
            side.innerHTML = `${TURN_ICON}<span>Virar tarefa</span><span>+ Tarefa</span>`
            side.setAttribute('aria-label', `Virar tarefa: ${text}`)
            side.hidden = look.done || !text || look.kind === 'unknown'
            side.disabled = false
          }
        }

        // Sem isto o editor perderia o cursor a cada caixa marcada.
        for (const control of [check, side])
          control.addEventListener('mousedown', (event) => event.preventDefault())
        check.addEventListener('change', () => {
          at((pos) => port.ask().onCheck(pos, check.checked))
          paint()
        })
        side.addEventListener('click', () => {
          const taskId = side.classList.contains('note-due') ? taskOfItem(current) : null
          if (taskId) port.ask().onWhen(taskId, side)
          else at(port.ask().onTurn)
        })
        const forget = port.onRepaint(paint)
        paint()

        return {
          dom,
          contentDOM,
          update: (next) => {
            if (next.type !== current.type) return false
            current = next
            paint()
            return true
          },
          stopEvent: (event) => box.contains(event.target as Node) || side.contains(event.target as Node),
          ignoreMutation: (mutation) =>
            mutation.type !== 'selection' && !contentDOM.contains(mutation.target),
          destroy: forget,
        }
      }
    },
  }).configure({ nested: true })
