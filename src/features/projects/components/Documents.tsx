import {
  type CSSProperties,
  type FormEvent,
  type ReactNode,
  useEffect,
  useEffectEvent,
  useId,
  useRef,
  useState,
} from 'react'
import { flushSync } from 'react-dom'
import { Link, useNavigate } from 'react-router'

import {
  Button,
  ErrorState,
  fieldClass,
  IconPlus,
  quietButton,
  Skeleton,
  toast,
  useGlide,
} from '@/components/ui'
import { domainOf, MAX_TITLE, MAX_URL, readLink, sameLink } from '@/features/library'
import { type Note, useNoteMutations } from '@/features/notes'
import { cn } from '@/lib/cn'
import { sizeText } from '@/lib/size'
import { useFocusKeeper } from '@/lib/useFocusKeeper'

import { repoInLink } from '../code'
import { whenText } from '../decisions'
import { filesIn, notesAbout, starterNote, withoutProject } from '../docs'
import { extensionOf, opensInTab, type ProjectFile, usedBy } from '../files'
import { useRepo } from '../github'
import { useProjectMutations } from '../hooks'
import { type Clock } from '../overview'
import { linksOf, type Project, type ProjectLink } from '../types'
import { useFileActions, useFileLink, useSending, useSweep, useTrashedBytes } from '../useFiles'

type Source<T> = { data: T | undefined; isError: boolean; refetch: () => void }

type Props = {
  project: Project
  /** A cor do espaço, para tingir as folhas. */
  tint: string | undefined
  notes: Source<Note[]>
  files: Source<ProjectFile[]>
  clock: Clock
  wide: boolean
}

/** Uma folha dentro de um bolso. */
type Doc = { id: string; title: string; day: string | null; body: ReactNode; actions: ReactNode }

/** Três bolsos: o que foi escrito, o que foi guardado e o que está em outro lugar. */
export function Documents({ project, tint, notes, files, clock, wide }: Props) {
  useSweep()
  const { add, remove } = useFileActions(project.id)
  const dropping = useFileDrop(add)
  const failed = [notes, files].filter((source) => source.isError && !source.data)
  if (failed.length)
    return (
      <div className="border-t border-divider px-5 py-8">
        <ErrorState
          title="Não deu para carregar os documentos"
          description="Confira a conexão e tente de novo."
          onRetry={() => failed.forEach((source) => source.refetch())}
        />
      </div>
    )
  return (
    <div
      style={{ '--c': tint ?? 'var(--blue)' } as CSSProperties}
      className="grid grid-cols-[minmax(0,1fr)] gap-[22px] border-t border-divider px-4 pt-[18px] pb-5 min-[73.75rem]:grid-cols-3 min-[73.75rem]:gap-[18px] min-[73.75rem]:px-[22px] min-[73.75rem]:pt-[22px] min-[73.75rem]:pb-6"
    >
      <NotesPocket project={project} notes={notes.data} clock={clock} />
      <FilesPocket
        project={project}
        files={files.data}
        clock={clock}
        dropping={dropping}
        hint={
          wide ? 'Solte um arquivo aqui, ou escolha no botão.' : 'Contrato, foto, planilha. Até 50 MB cada.'
        }
        onAdd={add}
        onRemove={remove}
      />
      <LinksPocket project={project} clock={clock} />
    </div>
  )
}

/** Arquivo solto em qualquer lugar da tela entra no projeto, em vez de abrir no navegador. */
function useFileDrop(onFiles: (files: File[]) => void) {
  const [over, setOver] = useState(false)
  const drop = useEffectEvent(onFiles)
  useEffect(() => {
    const carries = (event: DragEvent) => Boolean(event.dataTransfer?.types.includes('Files'))
    function onOver(event: DragEvent) {
      if (!carries(event)) return
      event.preventDefault()
      setOver(true)
    }
    function onLeave(event: DragEvent) {
      if (!event.relatedTarget) setOver(false)
    }
    function onDrop(event: DragEvent) {
      if (!carries(event)) return
      event.preventDefault()
      setOver(false)
      drop([...(event.dataTransfer?.files ?? [])])
    }
    window.addEventListener('dragover', onOver)
    window.addEventListener('dragleave', onLeave)
    window.addEventListener('drop', onDrop)
    return () => {
      window.removeEventListener('dragover', onOver)
      window.removeEventListener('dragleave', onLeave)
      window.removeEventListener('drop', onDrop)
    }
  }, [])
  return over
}

/** Mais que isto e as folhas do fundo cobrem a tela: o resto abre no toque. */
const SHOWN = 5

function Pocket({
  name,
  docs,
  empty,
  note,
  action,
  form,
  dropping = false,
}: {
  name: string
  /** `undefined` enquanto carrega. */
  docs: Doc[] | undefined
  empty: string
  note?: ReactNode
  action: ReactNode
  /** O campo que toma o lugar do nome e do botão enquanto se escreve nele. */
  form?: ReactNode
  dropping?: boolean
}) {
  const stack = useRef<HTMLDivElement>(null)
  const [picked, setPicked] = useState<string | null>(null)
  const [all, setAll] = useState(false)
  // Uma folha nova entra na frente, e é ela que abre.
  const newest = docs?.at(-1)?.id
  const [front, setFront] = useState(newest)
  if (front !== newest) {
    setFront(newest)
    setPicked(null)
  }
  const shown = all ? (docs ?? []) : (docs ?? []).slice(-SHOWN)
  const open = shown.find((doc) => doc.id === picked) ?? shown.at(-1)
  const more = (docs?.length ?? 0) - shown.length
  useGlide(stack, shown.map((doc) => doc.id).join(), { item: 'doc' })
  return (
    <section
      aria-label={name}
      className={cn(
        'flex min-w-0 flex-col transition-transform min-[73.75rem]:min-h-[396px]',
        dropping && '-translate-y-1',
      )}
    >
      <div ref={stack} className="flex flex-1 flex-col justify-end px-2.5 md:px-3.5">
        {more > 0 ? (
          <button
            type="button"
            onClick={() => setAll(true)}
            className={cn(quietButton, 'mb-1 self-center text-[12.5px]! text-fg-2!')}
          >
            e mais {more}
            <span className="sr-only"> em {name}</span>
          </button>
        ) : null}
        {!docs ? (
          <div className="mx-0 -mb-4 flex min-h-[210px] flex-col gap-3 rounded-t-[16px] p-4 doc-sheet">
            <Skeleton className="h-4 w-3/5" />
            <Skeleton className="h-3 w-full" />
            <Skeleton className="h-3 w-4/5" />
          </div>
        ) : shown.length ? (
          shown.map((doc, i) => (
            <DocSheet
              key={doc.id}
              doc={doc}
              open={doc === open}
              // As do fundo, um pouco mais estreitas.
              inset={Math.min(SHOWN - 1, shown.length - 1 - i) * 5}
              onOpen={() => setPicked(doc.id)}
            />
          ))
        ) : (
          <p className="m-0 mb-[30px] rounded-[18px] border-[1.5px] border-dashed border-[var(--blank-line)] p-[18px] text-center text-[14px] text-balance text-fg-2">
            {empty}
          </p>
        )}
      </div>
      <div
        className={cn(
          'relative z-2 flex min-h-[74px] items-center gap-2.5 rounded-[22px] py-3.5 pr-3.5 pl-5 pocket',
          dropping && 'pocket-open',
        )}
      >
        <div className={form ? 'sr-only' : 'min-w-0'}>
          <h3 className="m-0 flex items-baseline gap-2 font-display text-[16.5px] font-semibold tracking-[-0.02em]">
            {name}
            {docs?.length ? (
              <>
                {' '}
                <span className="font-sans text-[13px] font-medium tracking-normal text-fg-2 tabular">
                  {docs.length}
                </span>
              </>
            ) : null}
          </h3>
          {note ? <p className="m-0 text-[12.5px] leading-snug text-fg-2 tabular">{note}</p> : null}
        </div>
        {form ?? action}
      </div>
    </section>
  )
}

/** A folha da frente fica aberta; das outras se vê o nome, e um toque as traz. */
function DocSheet({
  doc,
  open,
  inset,
  onOpen,
}: {
  doc: Doc
  open: boolean
  inset: number
  onOpen: () => void
}) {
  return (
    <article
      data-doc={doc.id}
      aria-label={doc.title}
      className={cn('relative -mb-4 rounded-t-[16px] doc-sheet', open && 'z-1')}
      style={{ marginInline: inset }}
    >
      <h3 className="m-0">
        <button
          type="button"
          aria-expanded={open}
          onClick={onOpen}
          className={cn(
            'flex w-full cursor-pointer items-center gap-2.5 rounded-t-[16px] border-0 bg-transparent px-4 text-left focus-visible:shadow-none focus-visible:inset-ring-2 focus-visible:inset-ring-accent',
            open
              ? 'min-h-[52px] pt-1 font-display text-[16.5px] leading-snug font-semibold tracking-[-0.02em] text-fg-1'
              : 'min-h-[62px] pb-3.5 text-[14px] font-medium text-fg-2 hover:text-fg-1',
          )}
        >
          <span className="min-w-0 truncate">{doc.title}</span>{' '}
          {doc.day ? (
            <span className="ml-auto shrink-0 font-sans text-[12.5px] font-normal tracking-normal text-fg-3 tabular">
              {doc.day}
            </span>
          ) : null}
        </button>
      </h3>
      {open ? (
        <div className="flex min-h-[156px] flex-col gap-2.5 px-4 pt-0.5 pb-[26px] text-[14px] leading-[1.55] text-fg-2">
          {doc.body}
          <div className="-mx-2 mt-auto flex justify-between gap-4">{doc.actions}</div>
        </div>
      ) : null}
    </article>
  )
}

const lower = (text: string) => text.charAt(0).toLocaleLowerCase('pt-BR') + text.slice(1)
/** "hoje", "ontem", "18 dez". */
const dayText = (iso: string, clock: Clock) => lower(whenText(iso, clock))

const Away = ({ onClick, children, of }: { onClick: () => void; children: ReactNode; of: string }) => (
  <button type="button" onClick={onClick} className={cn(quietButton, 'text-fg-2!')}>
    {children}
    <span className="sr-only">: {of}</span>
  </button>
)

function NotesPocket({
  project,
  notes,
  clock,
}: {
  project: Project
  notes: Note[] | undefined
  clock: Clock
}) {
  const { create, update } = useNoteMutations()
  const navigate = useNavigate()
  const refocus = useFocusKeeper()

  function write() {
    const id = crypto.randomUUID()
    create.mutate({ id, workspace_id: project.workspace_id, title: '', content: starterNote(project) })
    void navigate(`/anotacoes/${id}`)
  }

  function detach({ id, content }: Note) {
    refocus('[data-new-note]')
    update.mutate({ id, patch: { content: withoutProject(content, project) } })
    toast({
      message: 'Saiu do projeto. A nota continua em Anotações',
      action: { label: 'Desfazer', onClick: () => update.mutate({ id, patch: { content } }) },
    })
  }

  return (
    <Pocket
      name="Notas"
      empty="As notas ligadas a este projeto aparecem aqui sozinhas."
      docs={
        notes &&
        notesAbout(notes, project).map(({ note, title, excerpt }) => ({
          id: note.id,
          title,
          day: dayText(note.updated_at, clock),
          body: <p className="m-0 line-clamp-4 wrap-anywhere">{excerpt || 'Nota em branco.'}</p>,
          actions: (
            <>
              <Link to={`/anotacoes/${note.id}`} className={quietButton}>
                Abrir nota<span className="sr-only">: {title}</span>
              </Link>
              <Away of={title} onClick={() => detach(note)}>
                Tirar daqui
              </Away>
            </>
          ),
        }))
      }
      action={
        <Button size="sm" variant="glass" data-new-note="" className="ml-auto" onClick={write}>
          <IconPlus size={15} />
          Nota
        </Button>
      }
    />
  )
}

function FilesPocket({
  project,
  files,
  clock,
  dropping,
  hint,
  onAdd,
  onRemove,
}: {
  project: Project
  files: ProjectFile[] | undefined
  clock: Clock
  dropping: boolean
  hint: string
  onAdd: (files: File[]) => void
  onRemove: (file: ProjectFile) => void
}) {
  const input = useRef<HTMLInputElement>(null)
  const sending = useSending(project.id)
  const refocus = useFocusKeeper()
  const own = files && filesIn(files, project.id)
  const trashed = useTrashedBytes()
  const total = usedBy(files ?? []) + trashed
  const elsewhere = (files?.length ?? 0) > (own?.length ?? 0)
  return (
    <>
      <Pocket
        name="Arquivos"
        empty={hint}
        dropping={dropping}
        docs={own?.map((file) => ({
          id: file.id,
          title: file.name,
          day: dayText(file.created_at, clock),
          body: (
            <div className="flex items-center gap-4">
              <PageGlyph label={extensionOf(file.name)} />
              <p className="m-0">
                <b className="block font-semibold text-fg-1 tabular">{sizeText(file.size_bytes)}</b>
                Guardado {dayText(file.created_at, clock)}
              </p>
            </div>
          ),
          actions: (
            <>
              <OpenFile file={file} />
              <Away
                of={file.name}
                onClick={() => {
                  refocus('[data-new-file]')
                  onRemove(file)
                }}
              >
                Excluir
              </Away>
            </>
          ),
        }))}
        note={
          sending.length ? (
            <span role="status">
              {sending.length === 1
                ? `Enviando ${sending[0]?.file.name}…`
                : `Enviando ${sending.length} arquivos…`}
            </span>
          ) : total ? (
            `${sizeText(total)} de 1 GB${elsewhere ? ', todos os projetos' : ''}${trashed ? `, ${sizeText(trashed)} na lixeira` : ''}`
          ) : null
        }
        action={
          <Button
            size="sm"
            variant="glass"
            data-new-file=""
            className="ml-auto"
            onClick={() => input.current?.click()}
          >
            <IconPlus size={15} />
            Arquivo
          </Button>
        }
      />
      <input
        ref={input}
        type="file"
        multiple
        hidden
        aria-label="Escolher arquivos"
        onChange={(event) => {
          const chosen = [...(event.target.files ?? [])]
          // O mesmo arquivo escolhido de novo também conta.
          event.target.value = ''
          onAdd(chosen)
        }}
      />
    </>
  )
}

/** O endereço vem pronto antes do toque: assim o navegador abre a aba sem reclamar. */
function OpenFile({ file }: { file: ProjectFile }) {
  const { url, online, failed, retry } = useFileLink(file)
  if (!online) return <p className="m-0 px-2 py-3 text-[13px]">Este arquivo precisa de internet.</p>
  if (failed)
    return (
      <button type="button" onClick={retry} className={quietButton}>
        ! Não abriu. Tentar de novo<span className="sr-only">: {file.name}</span>
      </button>
    )
  const label = opensInTab(file.mime) ? 'Abrir arquivo' : 'Baixar arquivo'
  if (!url)
    return (
      <span aria-busy="true" className={cn(quietButton, 'cursor-default! opacity-60')}>
        {label}
      </span>
    )
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" className={quietButton}>
      {label}
      <span className="sr-only">: {file.name}</span>
    </a>
  )
}

const PageGlyph = ({ label }: { label: string }) => (
  <svg aria-hidden="true" viewBox="0 0 58 74" fill="none" className="h-[74px] w-[58px] shrink-0">
    <g strokeWidth="1.5" style={{ stroke: 'var(--road-line)' }}>
      <path
        d="M7 2h31l17 17v46a7 7 0 0 1-7 7H7a5 5 0 0 1-5-5V7a5 5 0 0 1 5-5z"
        style={{ fill: 'var(--doc-page)' }}
      />
      <path d="M38 2v12a5 5 0 0 0 5 5h12" />
      <path d="M11 30h34M11 38h34M11 46h22" strokeWidth="2.5" strokeLinecap="round" opacity=".6" />
    </g>
    <text x="11" y="64" fontSize="11" fontWeight="700" style={{ fill: 'var(--led-cool)' }}>
      {label}
    </text>
  </svg>
)

function LinksPocket({ project, clock }: { project: Project; clock: Clock }) {
  const id = useId()
  const { update } = useProjectMutations()
  const { repo, loaded } = useRepo(project.id)
  const repoless = loaded && !repo
  const refocus = useFocusKeeper()
  const field = useRef<HTMLInputElement>(null)
  const [pasting, setPasting] = useState(false)
  const [text, setText] = useState('')
  const [wrong, setWrong] = useState<string | null>(null)
  const links = linksOf(project)
  const save = (next: ProjectLink[]) => update.mutate({ id: project.id, patch: { links: next } })

  function close() {
    refocus('[data-new-link]')
    setPasting(false)
    setText('')
    setWrong(null)
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    if (!text.trim()) return close()
    const link = readLink(text, true)
    if (!link) return setWrong('! Não achei um endereço nesse texto')
    if (links.some(({ url }) => sameLink(url, link.url))) return setWrong('! Esse link já está aqui')
    save([...links, { label: link.title, url: link.url, at: new Date().toISOString() }])
    toast({ message: 'Link guardado', detail: link.title, tone: 'success' })
    close()
  }

  function remove(link: ProjectLink) {
    refocus('[data-new-link]')
    save(links.filter(({ url }) => url !== link.url))
    toast({
      message: 'Link excluído',
      detail: link.label,
      action: { label: 'Desfazer', onClick: () => save(links) },
    })
  }

  return (
    <Pocket
      name="Links"
      empty="Protótipo, planilha, referência. Cole o endereço."
      docs={links.map((link) => ({
        id: link.url,
        title: link.label === link.url ? domainOf(link.url) : link.label,
        day: link.at ? dayText(link.at, clock) : null,
        body: (
          <>
            <p className="m-0 line-clamp-3 font-mono text-[14px] leading-snug font-medium wrap-anywhere text-fg-1">
              {link.url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')}
            </p>
            <p className="m-0 text-[13px]">Abre em outra aba.</p>
            {repoless && repoInLink(link.url) ? (
              <Link to="?ver=codigo" className={cn(quietButton, '-mx-2 self-start')}>
                Acompanhar o código
              </Link>
            ) : null}
          </>
        ),
        actions: (
          <>
            <a href={link.url} target="_blank" rel="noopener noreferrer" className={quietButton}>
              Abrir link<span aria-hidden="true">&nbsp;↗</span>
              <span className="sr-only">: {link.label}</span>
            </a>
            <Away of={link.label} onClick={() => remove(link)}>
              Excluir
            </Away>
          </>
        ),
      }))}
      form={
        pasting ? (
          <form noValidate onSubmit={submit} className="-ml-1.5 min-w-0 flex-1">
            <div className="flex gap-2">
              <input
                type="text"
                inputMode="url"
                aria-label="Endereço do link"
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                enterKeyHint="done"
                ref={field}
                maxLength={MAX_URL + MAX_TITLE}
                placeholder="Cole o endereço"
                value={text}
                aria-invalid={wrong !== null || undefined}
                aria-describedby={wrong ? `${id}-erro` : undefined}
                onChange={(event) => {
                  setText(event.target.value)
                  setWrong(null)
                }}
                onKeyDown={(event) => {
                  if (event.key !== 'Escape') return
                  event.stopPropagation()
                  close()
                }}
                className={cn(
                  fieldClass,
                  'min-w-0 flex-1 rounded-full! px-4! text-[15px]! max-md:text-[16px]!',
                )}
              />
              <Button type="submit">Guardar</Button>
            </div>
            {wrong ? (
              <p
                id={`${id}-erro`}
                role="alert"
                className="m-0 px-4 pt-1.5 text-[12.5px] font-medium text-danger-fg"
              >
                {wrong}
              </p>
            ) : null}
          </form>
        ) : undefined
      }
      action={
        <Button
          size="sm"
          variant="glass"
          data-new-link=""
          className="ml-auto"
          onClick={() => {
            // Na mesma hora do toque: no celular, é o que abre o teclado.
            flushSync(() => setPasting(true))
            field.current?.focus()
          }}
        >
          <IconPlus size={15} />
          Link
        </Button>
      }
    />
  )
}
