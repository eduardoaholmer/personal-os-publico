import { type FormEvent, useEffect, useRef, useState } from 'react'

import { Button, IconClose, IconCloudOff, Kbd, Segmented } from '@/components/ui'
import { domainOf, readLink, startsWithLink, titleFromUrl, useSavedLinks } from '@/features/library'
import { colorOf } from '@/features/workspaces'
import { cn } from '@/lib/cn'
import { useOutbox } from '@/lib/sync/useSyncStatus'
import { useOnline } from '@/lib/sync/useOnline'

import { useCaptureTask } from '../hooks'
import { CAPTURE_KINDS, type CaptureKind, KIND_ORDER } from '../kinds'
import { useCaptureStore } from '../store'

/**
 * Captura rápida (atalho C no desktop, botão central no celular): um campo só.
 * Modal no desktop, sheet de largura total no celular.
 */
export function QuickCapture() {
  const open = useCaptureStore((s) => s.open)
  const close = useCaptureStore((s) => s.close)
  const shared = useCaptureStore((s) => s.shared)
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) {
      dialog.showModal()
      // O <dialog> foca o primeiro controle (Fechar); a captura começa no campo.
      dialog.querySelector<HTMLElement>('[data-autofocus]')?.focus()
    }
    if (!open && dialog.open) dialog.close()
  }, [open])

  return (
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions -- Esc já fecha o <dialog>; o clique no fundo é só um atalho de ponteiro
    <dialog
      ref={ref}
      aria-labelledby="captura-titulo"
      onClose={close}
      onClick={(event) => {
        if (event.target === event.currentTarget) close()
      }}
      className="m-0 h-dvh max-h-none w-full max-w-none flex-col items-center justify-end bg-transparent p-0 text-fg-1 backdrop:bg-bg/60 open:flex md:justify-start md:px-4 md:pt-24"
    >
      {open ? <CaptureForm key={shared} shared={shared} onDone={close} /> : null}
    </dialog>
  )
}

const chipBase = 'flex min-h-9 max-w-full items-center gap-2 rounded-[11px] border text-[13px]'

function CaptureForm({ shared, onDone }: { shared: string; onDone: () => void }) {
  const capture = useCaptureTask()
  const [text, setText] = useState(shared)
  const [ignore, setIgnore] = useState<string[]>([])
  const [picked, setPicked] = useState<CaptureKind | null>(() => (readLink(text) ? 'link' : null))
  // Colou um endereço sem escolher o tipo: é para guardar o link.
  const kind = picked ?? (startsWithLink(text) ? 'link' : 'task')
  const input = useRef<HTMLInputElement>(null)
  const info = CAPTURE_KINDS[kind]
  const isEvent = kind === 'event'
  const link = kind === 'link' ? readLink(text, true) : null
  const parsed = capture.parse(link ? link.rest : text, [...ignore, ...info.ignore], isEvent)
  const title = link ? parsed.title || titleFromUrl(link.url) : parsed.title
  const workspace = parsed.workspace
    ? capture.workspaces.find((w) => w.id === parsed.workspace?.id)
    : undefined
  const when = capture.whenLabel(parsed)
  const needsDay = isEvent && Boolean(parsed.title) && !parsed.day
  const needsUrl = kind === 'link' && Boolean(text.trim()) && !link
  const canSave = Boolean(title && !needsDay && !needsUrl && (workspace ?? capture.defaultWorkspace))
  const online = useOnline()
  // Com a lista carregada, salvar um link repetido avisa em vez de criar outro.
  useSavedLinks()
  const queued = useOutbox().items.length

  function undo(...keys: Array<string | undefined>) {
    setIgnore((list) => [...list, ...keys.filter((k): k is string => Boolean(k))])
    input.current?.focus()
  }

  function insert(prefix: string) {
    setText((value) => `${value.trimEnd()}${value.trim() ? ' ' : ''}${prefix}`)
    input.current?.focus()
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    if (!canSave) return
    if (capture.saveAs[kind](parsed, link)) onDone()
  }

  return (
    <form
      onSubmit={submit}
      className="flex max-h-[92dvh] w-full flex-col overflow-y-auto rounded-t-[24px] glass-strong md:w-[680px] md:max-w-full md:rounded-[24px]"
    >
      {online ? null : (
        <div
          role="status"
          className="mx-[18px] mt-4 flex items-center gap-2.5 rounded-control border border-warning/30 bg-warning/8 px-3.5 py-2.5 text-[13px]"
        >
          <IconCloudOff size={16} className="shrink-0 text-warning-fg" />
          <span className="flex-1 font-semibold text-warning-fg">Você está offline</span>
          <span className="text-caption text-fg-2 tabular">
            {queued} {queued === 1 ? 'pendente' : 'pendentes'}
          </span>
        </div>
      )}
      <div className="flex items-center gap-3 pt-4 pr-4 pb-2 pl-[22px]">
        <h2 id="captura-titulo" className="m-0 flex-1 font-display text-[17px] font-bold">
          Captura rápida
        </h2>
        <span className="hidden items-center gap-2 text-caption text-fg-3 lg:flex">
          Atalho <Kbd>C</Kbd>
        </span>
        <Button type="button" variant="icon" size="sm" aria-label="Fechar captura rápida" onClick={onDone}>
          <IconClose size={18} />
        </Button>
      </div>

      <div className="px-[18px]">
        <Segmented
          aria-label="Tipo"
          value={kind}
          onChange={(value) => {
            setPicked(value)
            input.current?.focus()
          }}
          options={KIND_ORDER.map((value) => ({ value, label: CAPTURE_KINDS[value].label }))}
          className="mb-3 *:px-3! max-[23.375rem]:*:px-2! md:*:px-4!"
        />
        <div className="flex min-h-[60px] items-center rounded-card border border-line-field bg-fill-strong px-3.5 focus-within:border-accent/50 focus-within:ring-3 focus-within:ring-accent/16">
          <input
            ref={input}
            data-autofocus
            type="text"
            value={text}
            maxLength={info.max}
            onChange={(event) => {
              setText(event.target.value)
              if (!event.target.value.trim()) setIgnore([])
            }}
            aria-label={info.field}
            aria-describedby="captura-dica"
            placeholder={info.field}
            autoComplete="off"
            spellCheck={false}
            enterKeyHint="done"
            className="min-h-11 min-w-0 flex-1 border-0 bg-transparent text-[17px] text-fg-1 outline-none placeholder:text-fg-3 focus-visible:shadow-none"
          />
        </div>
        <p id="captura-dica" className="mx-0.5 mt-2.5 mb-0 text-[12.5px] leading-normal text-fg-3">
          {info.hint}
        </p>
      </div>

      <div
        role="group"
        aria-label="O que foi entendido"
        className="flex flex-wrap gap-2 px-[18px] pt-4 pb-[18px]"
      >
        {title && !needsUrl ? (
          <span className={cn(chipBase, 'border-line-strong bg-fill-strong px-3')}>
            <span className="text-fg-3">{info.label}</span>
            <span className="truncate font-semibold">{title}</span>
          </span>
        ) : null}
        {link && title !== domainOf(link.url) ? (
          <span className={cn(chipBase, 'border-line-strong bg-fill px-3')}>
            <span className="text-fg-2">Em</span>
            <span className="truncate font-semibold">{domainOf(link.url)}</span>
          </span>
        ) : null}
        {needsUrl ? (
          <span className={cn(chipBase, 'border-warning/32 bg-warning/10 px-3 text-warning-fg')}>
            <span className="font-semibold">! Falta o endereço</span>
          </span>
        ) : null}
        {parsed.day ? (
          <span className={cn(chipBase, 'border-cyan/32 bg-cyan/10 pr-1 pl-3')}>
            <span className="text-fg-2">Quando</span>
            <span className="font-semibold tabular">
              {when}
              {isEvent && !parsed.time ? ', dia inteiro' : ''}
            </span>
            <ChipRemove
              label="Remover data"
              onClick={() => undo(parsed.day?.implicit ? undefined : parsed.day?.key, parsed.time?.key)}
            />
          </span>
        ) : null}
        {workspace ? (
          <span className={cn(chipBase, 'border-line-strong bg-fill pr-1 pl-3')}>
            <span aria-hidden="true" className={cn('size-2 rounded-[3px]', colorOf(workspace.color).dot)} />
            <span className="text-fg-2">Espaço</span>
            <span className="font-semibold">{workspace.name}</span>
            <ChipRemove label="Remover espaço" onClick={() => undo(parsed.workspace?.key)} />
          </span>
        ) : null}
        {parsed.priority ? (
          <span
            className={cn(
              chipBase,
              'pr-1 pl-3',
              parsed.priority.value === 'high'
                ? 'border-warning/32 bg-warning/10 text-warning-fg'
                : 'border-line-strong bg-fill',
            )}
          >
            <span className="text-fg-2">Prioridade</span>
            <span className="font-semibold">
              {{ high: '↑ Alta', medium: '→ Média', low: '↓ Baixa' }[parsed.priority.value]}
            </span>
            <ChipRemove label="Remover prioridade" onClick={() => undo(parsed.priority?.key)} />
          </span>
        ) : null}
        {needsDay ? (
          <span className={cn(chipBase, 'border-warning/32 bg-warning/10 pr-1 pl-3 text-warning-fg')}>
            <span className="font-semibold">! Falta o dia</span>
            {['hoje', 'amanhã'].map((word) => (
              <button
                key={word}
                type="button"
                onClick={() => insert(word)}
                className="hit-area min-h-7 cursor-pointer rounded-lg border-0 bg-transparent px-2 font-medium text-fg-1 hover:bg-hover focus-visible:shadow-focus"
              >
                {word === 'hoje' ? 'Hoje' : 'Amanhã'}
              </button>
            ))}
          </span>
        ) : null}
        {!workspace ? (
          <button
            type="button"
            onClick={() => insert('#')}
            className={cn(
              chipBase,
              'cursor-pointer border-dashed border-line-strong bg-transparent px-3 font-medium text-fg-2 hover:text-fg-1 focus-visible:shadow-focus',
            )}
          >
            + Espaço
          </button>
        ) : null}
        {!parsed.priority && kind === 'task' ? (
          <button
            type="button"
            onClick={() => insert('!')}
            className={cn(
              chipBase,
              'cursor-pointer border-dashed border-line-strong bg-transparent px-3 font-medium text-fg-2 hover:text-fg-1 focus-visible:shadow-focus',
            )}
          >
            + Prioridade
          </button>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center gap-3 border-t border-divider bg-fill px-[18px] py-3.5 pb-[max(14px,env(safe-area-inset-bottom))] md:rounded-b-[24px]">
        {!online ? (
          <span className="min-w-[200px] flex-1 text-[12.5px] text-fg-2">
            Sem internet agora. Fica salvo neste aparelho e sincroniza sozinho quando a conexão voltar.
          </span>
        ) : !workspace && !capture.defaultWorkspace ? (
          // Primeiro acesso: os espaços padrão ainda estão sendo criados; sem isso o Enter não faria nada.
          <span role="status" className="min-w-[200px] flex-1 text-[12.5px] text-fg-2">
            Carregando seus espaços…
          </span>
        ) : workspace ? (
          <span className="min-w-[200px] flex-1 text-[12.5px] text-fg-2 max-md:hidden">
            Enter salva · Esc fecha
          </span>
        ) : (
          <span className="min-w-[200px] flex-1 text-[12.5px] text-fg-2">
            Sem # vai para{' '}
            <strong className="font-semibold text-fg-1">{capture.defaultWorkspace?.name}</strong>.
            <span className="hidden md:inline"> Enter salva.</span>
          </span>
        )}
        <Button type="button" variant="outline" size="sm" onClick={onDone} className="max-md:hidden">
          Cancelar
        </Button>
        <Button type="submit" size="sm" disabled={!canSave} className="max-md:flex-1">
          {online ? info.save : 'Salvar no aparelho'}
          <span aria-hidden="true" className="hidden md:inline">
            ↵
          </span>
        </Button>
      </div>
    </form>
  )
}

function ChipRemove({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="hit-area grid size-7 cursor-pointer place-items-center rounded-lg border-0 bg-transparent p-0 text-fg-2 hover:bg-hover hover:text-fg-1 focus-visible:shadow-focus"
    >
      <IconClose size={13} />
    </button>
  )
}
