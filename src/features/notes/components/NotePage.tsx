import { EditorContent } from '@tiptap/react'
import { type CSSProperties, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'

import { Button, clearToasts, IconMore, isCalm } from '@/components/ui'
import { cn } from '@/lib/cn'
import { localDateKey, shortDate } from '@/lib/dates'
import { useMediaQuery } from '@/lib/useMediaQuery'
import { useStuck } from '@/lib/useStuck'

import { useNoteMutations } from '../hooks'
import { type LinkOption, useLinkables } from '../linkables'
import { routeOf } from '../links'
import { type Note } from '../types'
import { useNoteEditor } from '../useNoteEditor'
import { type NotesData } from '../useNotesData'
import { useNoteTasks } from '../useNoteTasks'
import { FormatBar, PocketFormatBar } from './FormatBar'
import { LinkCard } from './LinkCard'
import { LinkSuggestions } from './LinkPicker'
import { NoteMenu, TagsCard, WhereCard } from './NoteCards'
import { NoteRail } from './NoteRail'
import { BackToWall, Dot, StarButton } from './parts'
import { SaveStatus } from './SaveStatus'
import { isUntouched } from '../wall'
import { WhenCard } from './WhenCard'

type Card = 'menu' | 'where' | 'tags' | 'link'

/** A nota aberta: uma folha larga, com as ligações e as vizinhas do lado. */
export function NotePage({ note, data, wall }: { note: Note; data: NotesData; wall: string }) {
  const { spaces, folders, clock } = data
  const wide = useMediaQuery('(min-width: 768px)')
  const navigate = useNavigate()
  const { star, trash, dropIfBlank } = useNoteMutations()
  const { turn } = useNoteTasks(clock)
  const linkables = useLinkables(data)

  const [card, setCard] = useState<Card | null>(null)
  const cardAnchor = useRef<HTMLElement | null>(null)
  const [when, setWhen] = useState<string | null>(null)
  const whenAnchor = useRef<HTMLElement | null>(null)
  const top = useRef<HTMLElement>(null)
  const stuck = useStuck(top)
  const paper = useRef<HTMLDivElement>(null)
  const heading = useRef<HTMLTextAreaElement>(null)

  const editing = useNoteEditor({
    note,
    data,
    paper,
    onWhen: (taskId, from) => {
      clearToasts()
      whenAnchor.current = from
      setWhen(taskId)
    },
    onLink: (ref) => void navigate(routeOf(ref)),
  })
  const { editor, mode, title, typing } = editing

  // A folha abre do começo; uma nota nova já espera o título.
  const [isNew] = useState(() => isUntouched({ title, content: editing.markdown }))
  useLayoutEffect(() => {
    document.documentElement.scrollTop = 0
    if (isNew) heading.current?.focus({ preventScroll: true })
  }, [isNew])

  // Aberta e deixada em branco, ela não fica no mural. O tempo é para a tela só ter trocado de lugar.
  const drop = useRef(dropIfBlank)
  useEffect(() => {
    drop.current = dropIfBlank
  })
  const leaving = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useEffect(() => {
    clearTimeout(leaving.current)
    const { id } = note
    return () => {
      leaving.current = setTimeout(() => drop.current(id), 0)
    }
  }, [note])

  function open(next: Card, from?: HTMLElement) {
    clearToasts()
    if (from) cardAnchor.current = from
    setCard(next)
  }
  // O aviso de "fechei" de um cartão pode chegar depois de outro ter aberto.
  const close = (own: Card) => () => setCard((shown) => (shown === own ? null : shown))

  function openLink(from: HTMLElement) {
    if (mode === 'md') editing.switchMode()
    open('link', from)
  }

  function choose(option: LinkOption, range?: { from: number; to: number }) {
    if (option.type !== 'new') return editing.insertLink(option, option.label, range)
    turn({
      note,
      texts: [option.label],
      onWhen: (taskId) => {
        whenAnchor.current = null
        setWhen(taskId)
      },
      write: ([id = ''], [label = option.label]) => editing.insertLink({ type: 'task', id }, label, range),
    })
  }

  const space = spaces.get(note.workspace_id)
  const folder = note.folder_id ? folders.get(note.folder_id) : undefined
  const name = title.trim() || 'Sem título'
  const chip =
    'flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border-0 bg-transparent px-2.5 text-[13px] font-medium text-fg-2 hover:bg-hover hover:text-fg-1 focus-visible:shadow-focus'

  return (
    <>
      <header
        ref={top}
        className={cn(
          '-mb-1.5 flex min-h-[46px] items-center gap-2 max-md:sticky max-md:top-0 max-md:z-20 max-md:-mx-4 max-md:-mt-2 max-md:border-b max-md:px-4 max-md:py-0.5',
          stuck ? 'max-md:border-line max-md:bg-bg-2' : 'max-md:border-transparent',
        )}
      >
        <BackToWall to={wall} />
        <SaveStatus
          state={editing.saving.state}
          savedAt={editing.saving.savedAt}
          onRetry={() => void editing.saving.retry()}
        />
        <StarButton on={note.favorite} size={19} onClick={() => star(note)} className="rounded-full" />
        <Button
          variant="icon"
          aria-label="Mais opções da nota"
          aria-haspopup="dialog"
          onClick={(event) => open('menu', event.currentTarget)}
        >
          <IconMore size={20} />
        </Button>
      </header>

      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-3.5 md:gap-5 min-[62.5rem]:grid-cols-[minmax(0,1fr)_284px] min-[83.25rem]:grid-cols-[minmax(0,1fr)_316px]">
        <article
          aria-label={name}
          style={{ '--c': space?.css, viewTransitionName: 'folha' } as CSSProperties}
          className="min-w-0 md:min-h-[740px] md:rounded-panel md:border md:border-line md:note-paper"
        >
          {wide ? (
            <FormatBar editor={editor} mode={mode} onMode={editing.switchMode} onLink={openLink} />
          ) : null}
          <div
            ref={paper}
            className="relative w-full max-w-[800px] px-1 pb-5 md:px-10 md:pt-[34px] md:pb-16 min-[83.25rem]:px-14"
          >
            <div className="-ml-2.5 flex flex-wrap items-center gap-x-1 text-[13px] text-fg-3">
              <button
                type="button"
                className={chip}
                aria-haspopup="dialog"
                onClick={(event) => open('where', event.currentTarget)}
              >
                <Dot className={space?.dotClass ?? 'bg-fg-3'} />
                <span>
                  <span className="sr-only">Fica em: </span>
                  {space?.name}
                  {folder ? `, ${folder.name}` : ''}
                </span>
              </button>
              <span className="px-2.5 max-md:hidden">{createdText(note, data)}</span>
              {note.tags.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  className={chip}
                  aria-haspopup="dialog"
                  onClick={(event) => open('tags', event.currentTarget)}
                >
                  #{tag}
                </button>
              ))}
              <button
                type="button"
                className={chip}
                aria-haspopup="dialog"
                onClick={(event) => open('tags', event.currentTarget)}
              >
                + Etiqueta
              </button>
            </div>

            <h1 className="sr-only">{name}</h1>
            <Grown value={title} className="mt-1 mb-3.5 md:mb-[22px]">
              <textarea
                ref={heading}
                aria-label="Título"
                rows={1}
                value={title}
                maxLength={300}
                placeholder="Sem título"
                enterKeyHint="next"
                onChange={(event) => editing.changeTitle(event.target.value.replace(/\n/g, ' '))}
                onKeyDown={(event) => {
                  if (event.key !== 'Enter' || event.nativeEvent.isComposing) return
                  event.preventDefault()
                  if (mode === 'rich') editor?.commands.focus('start')
                }}
              />
            </Grown>

            {mode === 'rich' ? (
              <EditorContent editor={editor} />
            ) : (
              <Grown
                value={editing.markdown}
                className="min-h-[420px] font-mono! text-[14px]! leading-[1.75]! font-normal! tracking-normal! text-paper-ink!"
              >
                <textarea
                  aria-label="Conteúdo em Markdown"
                  value={editing.markdown}
                  spellCheck={false}
                  onChange={(event) => editing.rewrite(event.target.value)}
                  onBlur={editing.settleMarks}
                />
              </Grown>
            )}

            {typing ? (
              <LinkSuggestions
                typing={typing}
                all={linkables}
                noteId={note.id}
                field={editor?.view.dom}
                onKeys={editing.onKeys}
                onChoose={(option) => choose(option, typing)}
                onClose={editing.stopTyping}
              />
            ) : null}
          </div>
        </article>

        <NoteRail
          note={note}
          markdown={editing.markdown}
          data={data}
          search={wall.replace('/anotacoes', '')}
          onTurnAll={editing.turnAll}
          onLink={openLink}
        />
      </div>

      {wide || mode === 'md' ? null : <PocketFormatBar editor={editor} onLink={openLink} />}
      {editing.restored ? (
        <p role="status" className="sr-only">
          Texto restaurado do rascunho deste aparelho.
        </p>
      ) : null}

      <NoteMenu
        open={card === 'menu'}
        anchor={cardAnchor}
        name={name}
        mode={mode}
        onClose={close('menu')}
        onWhere={() => open('where')}
        onTags={() => open('tags')}
        onMode={() => {
          setCard(null)
          editing.switchMode()
        }}
        onTrash={() => {
          setCard(null)
          trash(note)
          void navigate(wall, { viewTransition: !isCalm() })
        }}
      />
      <WhereCard
        open={card === 'where'}
        anchor={cardAnchor}
        note={note}
        data={data}
        onClose={close('where')}
      />
      <TagsCard
        open={card === 'tags'}
        anchor={cardAnchor}
        note={note}
        notes={data.notes}
        onClose={close('tags')}
      />
      <LinkCard
        open={card === 'link'}
        anchor={cardAnchor}
        all={linkables}
        noteId={note.id}
        onClose={close('link')}
        onChoose={(option) => {
          setCard(null)
          // Depois de o cartão devolver o foco: quem fica com ele é o texto.
          setTimeout(() => choose(option), 0)
        }}
      />
      <WhenCard taskId={when} clock={clock} anchor={whenAnchor} onClose={() => setWhen(null)} />
    </>
  )
}

function createdText(note: Note, { clock }: NotesData): string {
  const day = localDateKey(new Date(note.created_at), clock.timeZone)
  if (day === clock.today) return 'Criada hoje'
  return `Criada em ${shortDate(day, Number(clock.today.slice(0, 4)))}`
}

/** Um campo que cresce com o texto: uma cópia invisível, do mesmo tamanho, segura a altura. */
const Grown = ({
  value,
  className,
  children,
}: {
  value: string
  className?: string
  children: React.ReactElement
}) => (
  <div
    className={cn(
      'grid font-display text-[29px] leading-[1.12] font-semibold tracking-[-0.035em] text-fg-1 *:col-start-1 *:row-start-1 *:[letter-spacing:inherit] *:[font:inherit] md:text-[38px] [&>textarea]:h-full [&>textarea]:w-full [&>textarea]:resize-none [&>textarea]:overflow-hidden [&>textarea]:border-0 [&>textarea]:bg-transparent [&>textarea]:p-0 [&>textarea]:text-inherit [&>textarea]:caret-lume [&>textarea]:outline-none [&>textarea]:placeholder:text-fg-3 [&>textarea]:focus-visible:shadow-none',
      className,
    )}
  >
    <span aria-hidden="true" className="invisible break-words whitespace-pre-wrap">
      {value}{' '}
    </span>
    {children}
  </div>
)
