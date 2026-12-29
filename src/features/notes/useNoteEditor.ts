import { type Editor } from '@tiptap/core'
import { TaskList } from '@tiptap/extension-list'
import { Placeholder } from '@tiptap/extensions'
import { Markdown } from '@tiptap/markdown'
import { useEditor } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import { type RefObject, useCallback, useEffect, useRef, useState } from 'react'

import { toast } from '@/components/ui'

import { linkItem, marksOf, mirrorTasks, unlinkTask } from './blocks'
import {
  checkItem,
  createItemPort,
  itemsIn,
  linkItems,
  OneItemPerTask,
  taskOfItem,
  textOfItem,
  unlinkTasks,
} from './check-item'
import { draftToRestore } from './drafts'
import { useNoteAutosave } from './hooks'
import { LINK_PROTOCOLS, linkHref, parseHref } from './links'
import { type LinkRef, type Note } from './types'
import { type NotesData } from './useNotesData'
import { holdEditor, useNoteTasks } from './useNoteTasks'
import { dueLook, isLoose, itemsOf } from './wall'

/** O `[[` que está sendo digitado, e onde ele aparece na folha. */
export type Typing = { query: string; from: number; to: number; top: number; left: number }
const TYPING = /\[\[([^[\]\n]{0,40})$/

type Options = {
  note: Note
  data: NotesData
  /** A folha: a lista do `[[` se posiciona dentro dela. */
  paper: RefObject<HTMLElement | null>
  onWhen: (taskId: string, from: HTMLElement | null) => void
  onLink: (ref: LinkRef) => void
}

/** O texto da nota: o editor, o modo Markdown, o autosave e os itens que são tarefas. */
export function useNoteEditor({ note, data, paper, onWhen, onLink }: Options) {
  const { find, clock } = data
  const autosave = useNoteAutosave(note)
  const { turn, toggle } = useNoteTasks(clock)
  const [mode, setMode] = useState<'rich' | 'md'>('rich')
  // Um rascunho do aparelho mais novo que o servidor ganha (fechou a aba no meio da digitação).
  const [initial] = useState(
    () => draftToRestore(note.id, note) ?? { title: note.title, content: note.content },
  )
  const restored = initial.content !== note.content || initial.title !== note.title
  const [title, setTitle] = useState(initial.title)
  const [markdown, setMarkdown] = useState(initial.content)
  const [typing, setTyping] = useState<Typing | null>(null)
  /** Marcadas agora, enquanto a lista de tarefas ainda não respondeu. */
  const justMarked = useRef(new Map<string, boolean>())
  /** As marcas que o Markdown tinha ao abrir: o que mudar vale para as tarefas. */
  const marksBefore = useRef(new Map<string, boolean>())
  /** Sem cursor na folha, o que se liga vai para o fim dela. */
  const touched = useRef(false)

  const doneOf = (taskId: string) => {
    const task = find(taskId)
    return justMarked.current.get(taskId) ?? (task ? Boolean(task.completed_at) : undefined)
  }

  /** O editor sempre deixa uma linha vazia no fim, para o cursor: ela não faz parte da nota. */
  const textOf = (ed: Editor) => mirrorTasks(ed.getMarkdown(), doneOf).trimEnd()

  function save(ed: Editor) {
    const content = textOf(ed)
    setMarkdown(content)
    autosave.change({ content })
  }

  function mark(taskId: string, done: boolean) {
    const task = find(taskId)
    if (!task || Boolean(task.completed_at) === done) return
    justMarked.current.set(taskId, done)
    toggle(task)
  }

  function turnAt(ed: Editor, positions: number[]) {
    const items = positions.flatMap((pos) => {
      const item = ed.state.doc.nodeAt(pos)
      const text = item ? textOfItem(item) : ''
      return text ? [{ pos, text }] : []
    })
    turn({
      note,
      texts: items.map(({ text }) => text),
      onWhen: (taskId) => onWhen(taskId, null),
      write: (ids) =>
        ed.view.dispatch(
          linkItems(
            ed.state,
            items.map(({ pos }, i) => ({ pos, taskId: ids[i] ?? '' })),
          ),
        ),
    })
  }

  /** Com a lista do `[[` aberta, setas e Enter são dela. */
  const answerKey = useRef<((key: string) => boolean) | null>(null)
  const onKeys = useCallback((answer: ((key: string) => boolean) | null) => {
    answerKey.current = answer
  }, [])
  const [port] = useState(createItemPort)

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3] },
        link: {
          openOnClick: false,
          autolink: true,
          protocols: LINK_PROTOCOLS,
          HTMLAttributes: { target: null },
        },
      }),
      TaskList,
      checkItem(port),
      OneItemPerTask,
      Placeholder.configure({
        includeChildren: true,
        placeholder: ({ editor: ed, node, pos }) => {
          if (ed.isEmpty && node.type.name === 'paragraph' && ed.state.doc.childCount === 1 && pos === 0)
            return 'Escreva aqui. [[ liga a uma tarefa, projeto ou nota'
          if (node.type.name === 'heading') return 'Subtítulo'
          return ed.state.doc.resolve(pos).parent.type.name === 'taskItem' ? 'O que falta fazer?' : ''
        },
      }),
      Markdown,
    ],
    content: initial.content,
    contentType: 'markdown',
    shouldRerenderOnTransaction: false,
    editorProps: {
      attributes: {
        class: 'note-prose',
        'aria-label': 'Conteúdo da anotação',
        'aria-multiline': 'true',
        role: 'textbox',
      },
      handleKeyDown: (_view, event) => answerKey.current?.(event.key) ?? false,
      handleDOMEvents: {
        focus: () => {
          touched.current = true
          return false
        },
        click: (_view, event) => {
          const anchor = (event.target as HTMLElement).closest('a[href]')
          const ref = parseHref(anchor?.getAttribute('href'))
          if (!anchor || !ref) return false
          // O texto de um item que é tarefa se edita como qualquer texto.
          const line = anchor.closest('li[data-task] > div > p')
          if (ref.type === 'task' && line?.querySelector('a[href^="tarefa:"]') === anchor) return false
          event.preventDefault()
          onLink(ref)
          return true
        },
      },
    },
    onUpdate: ({ editor: ed }) => {
      save(ed)
      follow(ed)
    },
    onSelectionUpdate: ({ editor: ed }) => follow(ed),
    onBlur: () => setTyping(null),
  })

  /** Acompanha o `[[` até o cursor sair dele. */
  function follow(ed: Editor) {
    const { from, empty } = ed.state.selection
    const before = empty ? ed.state.doc.textBetween(Math.max(0, from - 44), from, '\n', '\0') : ''
    const match = TYPING.exec(before)
    if (!match) return setTyping(null)
    let [top, left] = [0, 0]
    try {
      const caret = ed.view.coordsAtPos(from)
      const box = paper.current?.getBoundingClientRect()
      if (box) {
        top = caret.bottom - box.top + 8
        left = Math.max(12, Math.min(caret.left - box.left - 20, box.width - 332))
      }
    } catch {
      // Sem layout (testes): fica no canto.
    }
    setTyping({ query: match[1] ?? '', from: from - match[0].length, to: from, top, left })
  }

  useEffect(() => {
    port.connect({
      look: (taskId, checked) => {
        const task = taskId ? find(taskId) : null
        if (!task) return { kind: taskId && task === undefined ? 'unknown' : 'note', done: checked }
        const done = doneOf(task.id) ?? false
        const due = done
          ? { text: 'feita', tone: 'done' as const }
          : dueLook({ ...task, completed_at: null }, clock)
        return { kind: 'task', done, taskId: task.id, due }
      },
      onCheck: (pos, checked) => {
        const item = editor?.state.doc.nodeAt(pos)
        if (!editor || !item) return
        const taskId = taskOfItem(item)
        const task = taskId ? find(taskId) : null
        if (task === undefined) {
          toast({ message: 'Essa tarefa ainda não carregou. Tente de novo em instantes.' })
          return
        }
        if (task) mark(task.id, checked)
        const tr = editor.state.tr.setNodeMarkup(pos, undefined, { ...item.attrs, checked })
        // Desfazer no texto não reabre a tarefa: para isso há o "Desfazer" do aviso.
        if (task) tr.setMeta('addToHistory', false)
        editor.view.dispatch(tr)
      },
      onTurn: (pos) => {
        if (editor) turnAt(editor, [pos])
      },
      onWhen,
    })
  })

  // Uma tarefa mudou (aqui ou em outra tela): os itens acompanham.
  useEffect(() => {
    justMarked.current.clear()
    port.repaint()
  }, [find, clock, port])

  useEffect(() => {
    if (restored) autosave.adopt(initial)
    // Só na abertura da nota.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function rewrite(content: string) {
    setMarkdown(content)
    autosave.change({ content })
  }

  const drop = useRef<(taskIds: string[]) => void>(() => {})
  useEffect(() => {
    drop.current = (taskIds) => {
      if (mode === 'md') rewrite(taskIds.reduce(unlinkTask, markdown))
      else if (editor) editor.view.dispatch(unlinkTasks(editor.state, taskIds))
    }
  })
  useEffect(() => holdEditor(note.id, (taskIds) => drop.current(taskIds)), [note.id])

  /** Todos os itens que só existem aqui viram tarefa de uma vez. */
  function turnAll() {
    if (mode === 'md') {
      const items = itemsOf({ id: `${note.id}:md`, content: markdown }, find).filter(isLoose)
      return turn({
        note,
        texts: items.map((item) => item.text),
        onWhen: (taskId) => onWhen(taskId, null),
        write: (ids) =>
          rewrite(
            items.reduce(
              (text, item, i) =>
                linkItem(item.taskId ? unlinkTask(text, item.taskId) : text, item.line, ids[i] ?? ''),
              markdown,
            ),
          ),
      })
    }
    if (!editor) return
    const loose = itemsIn(editor.state.doc).filter(({ node }) => {
      const taskId = taskOfItem(node)
      return !node.attrs.checked && textOfItem(node) && (!taskId || find(taskId) === null)
    })
    turnAt(
      editor,
      loose.map(({ pos }) => pos),
    )
  }

  /** O que mudou de marca no Markdown vale para as tarefas dos dois lados. */
  function settleMarks() {
    for (const [taskId, done] of marksOf(markdown)) {
      const before = marksBefore.current.get(taskId)
      if (before !== undefined && before !== done) mark(taskId, done)
    }
    marksBefore.current = marksOf(markdown)
  }

  function switchMode() {
    if (!editor) return
    if (mode === 'rich') {
      const content = textOf(editor)
      marksBefore.current = marksOf(content)
      setMarkdown(content)
      setTyping(null)
      return setMode('md')
    }
    settleMarks()
    editor.commands.setContent(markdown, { contentType: 'markdown', emitUpdate: false })
    setMode('rich')
  }

  /** Põe a ligação no lugar do `[[`, no cursor ou, se ninguém escreveu ainda, no fim da folha. */
  function insertLink(ref: LinkRef, label: string, range?: { from: number; to: number }) {
    if (!editor) return
    const link = {
      type: 'text',
      text: label,
      marks: [{ type: 'link', attrs: { href: linkHref(ref.type, ref.id) } }],
    }
    const content = [link, { type: 'text', text: ' ' }]
    setTyping(null)
    if (range) return void editor.chain().focus().deleteRange(range).insertContent(content).run()
    if (touched.current) return void editor.chain().focus().insertContent(content).run()
    const { doc } = editor.state
    const emptyEnd = doc.lastChild?.type.name === 'paragraph' && doc.lastChild.childCount === 0
    if (emptyEnd) return void editor.chain().focus('end').insertContent(content).run()
    editor.chain().insertContentAt(doc.content.size, { type: 'paragraph', content }).focus('end').run()
  }

  return {
    editor,
    mode,
    switchMode,
    title,
    changeTitle: (value: string) => {
      setTitle(value)
      autosave.change({ title: value })
    },
    markdown,
    rewrite,
    settleMarks,
    typing,
    onKeys,
    stopTyping: () => setTyping(null),
    insertLink,
    turnAll,
    restored,
    saving: autosave,
  }
}

export type NoteEditing = ReturnType<typeof useNoteEditor>
