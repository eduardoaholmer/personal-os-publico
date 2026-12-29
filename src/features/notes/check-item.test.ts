import { TaskList } from '@tiptap/extension-list'
import { Markdown } from '@tiptap/markdown'
import { Editor } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  checkItem,
  createItemPort,
  type ItemActions,
  itemsIn,
  linkItems,
  OneItemPerTask,
  taskOfItem,
  textOfItem,
  unlinkTasks,
} from './check-item'
import { LINK_PROTOCOLS } from './links'

const T1 = '11111111-1111-4111-8111-111111111111'
const T2 = '22222222-2222-4222-8222-222222222222'

let editor: Editor | undefined
afterEach(() => {
  editor?.destroy()
  document.body.replaceChildren()
})

function open(content: string, actions: Partial<ItemActions> = {}) {
  const port = createItemPort()
  const connect = (next: Partial<ItemActions>) =>
    port.connect({
      look: (_id, done) => ({ kind: 'note', done }),
      onCheck: () => {},
      onTurn: () => {},
      onWhen: () => {},
      ...next,
    })
  connect(actions)
  editor = new Editor({
    element: document.body.appendChild(document.createElement('div')),
    extensions: [
      StarterKit.configure({ link: { protocols: LINK_PROTOCOLS } }),
      TaskList,
      checkItem(port),
      OneItemPerTask,
      Markdown,
    ],
    content,
    contentType: 'markdown',
  })
  const ed = editor
  return { ed, port, connect, text: () => ed.getMarkdown().trimEnd(), items: () => itemsIn(ed.state.doc) }
}

describe('itens no editor', () => {
  it('acha os itens, também os de dentro, com o texto e a tarefa de cada um', () => {
    const { items } = open(`- [ ] Comprar pregos\n  - [x] De aço\n- [ ] [Medir](tarefa:${T1}) a janela`)
    expect(items().map(({ node }) => [textOfItem(node), taskOfItem(node)])).toEqual([
      ['Comprar pregos', null],
      ['De aço', null],
      ['Medir a janela', T1],
    ])
  })

  it('o texto do item vira o link, sem mexer no link que já estava nele, e volta', () => {
    const { ed, items, text } = open('- [ ] Mandar **as fotos** da\n- [ ] Ver [Ata](nota:x1)')
    const [first, second] = items()
    ed.view.dispatch(
      linkItems(ed.state, [
        { pos: first?.pos ?? 0, taskId: T1 },
        { pos: second?.pos ?? 0, taskId: T2 },
      ]),
    )
    expect(items().map(({ node }) => taskOfItem(node))).toEqual([T1, T2])
    expect(text()).toContain(`[Ver](tarefa:${T2}) [Ata](nota:x1)`)
    ed.view.dispatch(unlinkTasks(ed.state, [T1, T2]))
    expect(text()).toBe('- [ ] Mandar **as fotos** da\n- [ ] Ver [Ata](nota:x1)')
  })

  it('dividir o item não deixa a mesma tarefa em dois', () => {
    const { ed, items } = open(`- [ ] [Mandar as fotos](tarefa:${T1})`)
    // Depois de "Mandar": 1 da lista, 1 do item, 1 do parágrafo.
    ed.commands.setTextSelection(3 + 'Mandar'.length)
    ed.commands.splitListItem('taskItem')
    expect(items().map(({ node }) => [textOfItem(node), taskOfItem(node)])).toEqual([
      ['Mandar', T1],
      ['as fotos', null],
    ])
  })

  it('a caixa mostra a tarefa e muda quando ela muda, e só pede: quem marca é a tela', () => {
    const onCheck = vi.fn()
    const due = { text: 'hoje', tone: 'today' } as const
    const look =
      (done: boolean): ItemActions['look'] =>
      (id, checked) =>
        id ? { kind: 'task', done, taskId: id, due } : { kind: 'note', done: checked }
    const { ed, port, connect } = open(`- [x] [Mandar](tarefa:${T1})\n- [x] Medir`, {
      look: look(false),
      onCheck,
    })
    const boxes = () => [...ed.view.dom.querySelectorAll<HTMLInputElement>('input[type=checkbox]')]
    // O texto diz feito; a tarefa, não. Vale a tarefa.
    expect(boxes().map((box) => [box.checked, box.getAttribute('aria-label')])).toEqual([
      [false, 'Concluir a tarefa: Mandar'],
      [true, 'Reabrir: Medir'],
    ])
    connect({ look: look(true), onCheck })
    port.repaint()
    expect(boxes()[0]?.checked).toBe(true)
    boxes()[1]?.click()
    expect(onCheck).toHaveBeenCalledWith(expect.any(Number), false)
  })
})
