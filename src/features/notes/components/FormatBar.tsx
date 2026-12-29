import { type Editor } from '@tiptap/core'
import { useEditorState } from '@tiptap/react'
import { type ReactNode } from 'react'

import { useTakeBottomBar } from '@/components/layout'
import { IconCode, makeIcon } from '@/components/ui'
import { cn } from '@/lib/cn'
import { useKeyboardInset } from '@/lib/useKeyboardInset'

const IconBold = makeIcon(<path d="M8 5h5a3.5 3.5 0 0 1 0 7H8zM8 12h6a3.5 3.5 0 0 1 0 7H8z" />, 2.2)
const IconItalic = makeIcon(<path d="M14 5h-3M13 19h-3M13.5 5l-3 14" />, 2)
const IconHeading = makeIcon(<path d="M6.5 5v14M17.5 5v14M6.5 12h11" />, 2.2)
const IconBullets = makeIcon(
  <>
    <path d="M10 7h10M10 12h10M10 17h10" />
    <path d="M5 7h.01M5 12h.01M5 17h.01" strokeWidth={3} />
  </>,
  1.8,
)
const IconChecks = makeIcon(
  <>
    <rect x="3.5" y="5" width="7" height="7" rx="2" />
    <path d="m5.5 8.5 1.2 1.2 2-2.2M14 8.5h6.5M14 16.5h6.5" />
    <rect x="3.5" y="14" width="7" height="6" rx="2" />
  </>,
  1.7,
)
const IconQuote = makeIcon(
  <path d="M5 17c2.5-1 3.5-3 3.5-5.5H5V7h5v5c0 3-1.5 5.5-4 6.5M14 17c2.5-1 3.5-3 3.5-5.5H14V7h5v5c0 3-1.5 5.5-4 6.5" />,
  1.7,
)
const IconLink = makeIcon(
  <path d="M10 14a4 4 0 0 0 5.7 0l3-3A4 4 0 0 0 13 5.3l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3A4 4 0 0 0 11 18.7l1-1" />,
  1.8,
)

type Props = {
  editor: Editor | null
  mode: 'rich' | 'md'
  onMode: () => void
  onLink: (from: HTMLElement) => void
}

/** Formatação, presa no topo da folha enquanto o texto rola. */
export function FormatBar({ editor, mode, onMode, onLink }: Props) {
  return (
    <div
      role="toolbar"
      aria-label="Formatação"
      className="sticky top-0 z-3 no-scrollbar flex items-center gap-0.5 overflow-x-auto rounded-t-panel border-b border-divider bg-paper-tools px-3.5 py-2"
    >
      {mode === 'rich' ? <Tools editor={editor} /> : null}
      {mode === 'rich' ? (
        <>
          <i aria-hidden="true" className="mx-2 h-[22px] w-px shrink-0 bg-line-strong" />
          <button
            type="button"
            onMouseDown={(event) => event.preventDefault()}
            onClick={(event) => onLink(event.currentTarget)}
            className="flex min-h-11 shrink-0 cursor-pointer items-center gap-2 rounded-[14px] border-0 bg-transparent px-3 text-[13.5px] font-medium text-link hover:bg-hover hover:text-fg-1 focus-visible:shadow-focus"
          >
            <IconLink size={18} />
            Ligar
          </button>
        </>
      ) : null}
      <button
        type="button"
        aria-pressed={mode === 'md'}
        onClick={onMode}
        className={cn(
          'ml-auto min-h-11 shrink-0 cursor-pointer rounded-[14px] border-0 px-3.5 text-[13px] font-medium focus-visible:shadow-focus',
          mode === 'md'
            ? 'bg-fill-active text-fg-1'
            : 'bg-transparent text-fg-2 hover:bg-hover hover:text-fg-1',
        )}
      >
        Markdown
      </button>
    </div>
  )
}

/** No celular ela toma o lugar do menu de baixo, e sobe com o teclado. */
export function PocketFormatBar({ editor, onLink }: Omit<Props, 'mode' | 'onMode'>) {
  useTakeBottomBar()
  const keyboard = useKeyboardInset()
  return (
    <div
      role="toolbar"
      aria-label="Formatação"
      style={keyboard ? { bottom: keyboard + 8 } : undefined}
      className="fixed inset-x-3 bottom-[max(12px,env(safe-area-inset-bottom))] z-30 flex h-[62px] items-center rounded-panel p-1.5 glass-strong"
    >
      <Tools editor={editor} compact />
      <Tool label="Ligar a tarefa, projeto ou nota" wide onClick={onLink}>
        <IconLink size={20} />
      </Tool>
    </div>
  )
}

function Tools({ editor, compact = false }: { editor: Editor | null; compact?: boolean }) {
  const active = useEditorState({
    editor,
    selector: ({ editor: ed }) =>
      ed
        ? {
            bold: ed.isActive('bold'),
            italic: ed.isActive('italic'),
            heading: ed.isActive('heading'),
            bullet: ed.isActive('bulletList'),
            checks: ed.isActive('taskList'),
            code: ed.isActive('code') || ed.isActive('codeBlock'),
            quote: ed.isActive('blockquote'),
          }
        : null,
  })
  const run = () => editor?.chain().focus()
  const size = compact ? 20 : 19
  const tool = (label: string, pressed: boolean | undefined, onClick: () => void, icon: ReactNode) => (
    <Tool label={label} pressed={pressed ?? false} wide={compact} onClick={onClick}>
      {icon}
    </Tool>
  )
  return (
    <>
      {tool('Negrito', active?.bold, () => run()?.toggleBold().run(), <IconBold size={size} />)}
      {compact
        ? null
        : tool('Itálico', active?.italic, () => run()?.toggleItalic().run(), <IconItalic size={size} />)}
      {tool(
        'Subtítulo',
        active?.heading,
        () => run()?.toggleHeading({ level: 2 }).run(),
        <IconHeading size={size} />,
      )}
      {tool('Lista', active?.bullet, () => run()?.toggleBulletList().run(), <IconBullets size={size} />)}
      {tool(
        'Itens para marcar',
        active?.checks,
        () => run()?.toggleTaskList().run(),
        <IconChecks size={size} />,
      )}
      {compact
        ? null
        : tool(
            'Código',
            active?.code,
            // Com um trecho escolhido, só ele; sem escolha, um bloco inteiro.
            () =>
              editor?.state.selection.empty && !editor.isActive('code')
                ? run()?.toggleCodeBlock().run()
                : run()?.toggleCode().run(),
            <IconCode size={size} />,
          )}
      {compact
        ? null
        : tool('Citação', active?.quote, () => run()?.toggleBlockquote().run(), <IconQuote size={size} />)}
    </>
  )
}

function Tool({
  label,
  pressed,
  wide,
  onClick,
  children,
}: {
  label: string
  pressed?: boolean
  wide: boolean
  onClick: (from: HTMLElement) => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={pressed}
      title={label}
      // O cursor continua no texto (e o teclado do celular, aberto).
      onMouseDown={(event) => event.preventDefault()}
      onClick={(event) => onClick(event.currentTarget)}
      className={cn(
        'grid shrink-0 cursor-pointer place-items-center rounded-[14px] border-0 p-0 focus-visible:shadow-focus',
        wide ? 'min-h-[50px] min-w-11 flex-1 rounded-[16px]' : 'size-11',
        pressed ? 'bg-fill-active text-fg-1' : 'bg-transparent text-fg-2 hover:bg-hover hover:text-fg-1',
      )}
    >
      {children}
    </button>
  )
}
