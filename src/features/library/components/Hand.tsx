import { type FormEvent, type ReactNode, type Ref, useEffect, useId, useLayoutEffect, useRef } from 'react'

import { Button, ButtonLink, fieldClass, IconExternal, isCalm, quietButton } from '@/components/ui'
import { cn } from '@/lib/cn'
import { agoText, localDateKey, shortDate } from '@/lib/dates'

import { type LibraryOverview } from '../hooks'
import { domainOf } from '../links'
import { mediumIn, waitingDays } from '../pile'
import { type SavedLink } from '../types'
import { MEDIA } from '../words'
import { Cover } from './Cover'

const card = 'flex flex-col gap-[18px] px-[18px] pt-5 pb-6 md:px-[22px] md:pb-3.5'
/** Sem uma linha em cima da capa, ela desce para o "Fechar" da folha não encostar. */
const clear = 'max-lg:pt-12'
const links = '-mx-2 -mt-2 flex flex-wrap justify-between'

/** O link na mão: a capa grande, abrir, e dizer que já leu. */
export function Hand({
  link,
  suggested,
  turned,
  overview,
  onRead,
  onDraw,
  onEdit,
  onDiscard,
}: {
  link: SavedLink
  suggested: boolean
  /** Entrou no lugar de outro: a capa vira para a frente. */
  turned: boolean
  overview: LibraryOverview
  onRead: () => void
  onDraw?: () => void
  onEdit: () => void
  onDiscard: () => void
}) {
  const id = useId()
  const { spaces, today, timeZone } = overview
  const space = spaces.get(link.workspace_id)
  const stage = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (!turned || isCalm()) return
    stage.current?.animate?.([{ transform: 'rotateY(70deg)', opacity: 0 }, {}], {
      duration: 380,
      easing: 'ease-out',
    })
  }, [turned])
  return (
    <article aria-label="Link na mão" className={cn(card, !suggested && clear)}>
      {suggested ? <p className="m-0 text-[14px] text-fg-2">Sugestão de hoje</p> : null}
      <Stage ref={stage}>
        <Cover link={link} space={space} size="big" heading={id} />
      </Stage>
      <div className="flex flex-col gap-1.5 text-[14px] text-fg-2">
        {link.notes ? (
          <p className="m-0 line-clamp-6 text-[16px] leading-[1.45] wrap-anywhere whitespace-pre-line text-fg-1">
            {link.notes}
          </p>
        ) : null}
        <p className="m-0 flex items-center gap-2">
          <span aria-hidden="true" className={cn('size-2 shrink-0 rounded-[3px]', space?.dot)} />
          <span className="min-w-0 truncate">
            {space?.name}, salvo {agoText(waitingDays(link, today, timeZone))}
          </span>
        </p>
        <p className="m-0 truncate">{domainOf(link.url)}</p>
      </div>
      <div className="grid grid-cols-2 gap-2.5">
        <ButtonLink data-hand-open="" href={link.url}>
          Abrir
          <IconExternal size={16} />
          <span className="sr-only">em outra aba: {link.title}</span>
        </ButtonLink>
        <Button variant="glass" onClick={onRead}>
          {MEDIA[mediumIn(link)].act}
        </Button>
      </div>
      <div className={links}>
        {onDraw ? (
          <button type="button" data-hand-draw="" className={quietButton} onClick={onDraw}>
            Sortear outro
          </button>
        ) : null}
        <button type="button" className={quietButton} onClick={onEdit}>
          Editar
        </button>
        <button type="button" className={quietButton} onClick={onDiscard}>
          Tirar
        </button>
      </div>
    </article>
  )
}

/** Acabou de ler: o carimbo já vale, e a tela pergunta o que ficou. A linha é opcional. */
export function Stamped({
  link,
  line,
  overview,
  focus,
  onLine,
  onKeep,
  onSkip,
  onNote,
  onNotYet,
}: {
  link: SavedLink
  /** O que está sendo escrito. */
  line: string
  overview: LibraryOverview
  /** No celular o teclado cobriria o carimbo: o foco fica no cartão. */
  focus: boolean
  onLine: (line: string) => void
  onKeep: () => void
  onSkip: () => void
  onNote: () => void
  onNotYet: () => void
}) {
  const id = useId()
  const box = useRef<HTMLElement>(null)
  const field = useRef<HTMLTextAreaElement>(null)
  const { spaces, today, timeZone } = overview
  const { done } = MEDIA[mediumIn(link)]
  const day = link.read_at ? localDateKey(new Date(link.read_at), timeZone) : today

  useEffect(() => {
    ;(focus ? field.current : box.current)?.focus({ preventScroll: true })
  }, [focus])

  function submit(event: FormEvent) {
    event.preventDefault()
    onKeep()
  }
  return (
    <article ref={box} tabIndex={-1} aria-label="Link na mão" className={cn(card, clear, 'outline-none')}>
      <Stage>
        <Cover link={link} space={spaces.get(link.workspace_id)} size="big" heading={`${id}-t`}>
          <span className="absolute right-[7%] bottom-[9%] z-3 grid -rotate-11 animate-stamp justify-items-center stamp px-[15px] pt-[7px] pb-2 font-display text-[25px] leading-none font-extrabold tracking-[-0.03em]">
            {done}{' '}
            <small className="mt-1 font-sans text-[14px] leading-tight font-semibold tracking-normal">
              {shortDate(day, Number(today.slice(0, 4)))}
            </small>
          </span>
        </Cover>
      </Stage>
      <form noValidate onSubmit={submit} className="flex flex-col gap-2.5">
        <label
          htmlFor={`${id}-l`}
          className="font-display text-[18px] leading-tight font-semibold tracking-[-0.02em]"
        >
          O que ficou?
        </label>
        <textarea
          ref={field}
          id={`${id}-l`}
          rows={2}
          maxLength={600}
          value={line}
          placeholder="Uma linha para você lembrar depois"
          aria-describedby={`${id}-a`}
          onChange={(event) => onLine(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return
            event.preventDefault()
            onKeep()
          }}
          className={cn(
            fieldClass,
            'field-sizing-content max-h-40 min-h-[74px] resize-none rounded-[18px]! px-4! py-3! text-[16px]! leading-[1.4]!',
          )}
        />
        <p id={`${id}-a`} className="m-0 text-[13.5px] text-fg-2">
          Já está na estante. Esta linha é opcional.
        </p>
        <div className="grid grid-cols-2 gap-2.5">
          <Button type="submit">Guardar</Button>
          <Button variant="glass" onClick={onSkip}>
            Pular
          </Button>
        </div>
      </form>
      <div className={links}>
        <button type="button" className={quietButton} onClick={onNote}>
          Escrever uma nota
        </button>
        <button type="button" className={quietButton} onClick={onNotYet}>
          Ainda não terminei
        </button>
      </div>
    </article>
  )
}

const Stage = ({ ref, children }: { ref?: Ref<HTMLDivElement>; children: ReactNode }) => (
  <div className="grid min-h-[200px] place-items-center pt-2.5 pb-3 perspective-[900px]">
    <div ref={ref} className="transform-3d">
      {children}
    </div>
  </div>
)
