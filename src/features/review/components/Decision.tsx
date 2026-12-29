import { type PointerEvent as ReactPointerEvent, type ReactNode, type RefObject } from 'react'
import { Link } from 'react-router'

import {
  Button,
  IconCheck,
  IconNoDate,
  IconPlus,
  type IconProps,
  IconSkip,
  IconTrash,
  Led,
} from '@/components/ui'
import { colorOf, useActiveWorkspaces } from '@/features/workspaces'
import { cn } from '@/lib/cn'
import { daysBetween, localDateKey, weekdayShort } from '@/lib/dates'

import { type Review } from '../hooks'
import { type Pending } from '../logic'
import { type Decide } from '../useDecide'
import { ageText, count, dayNumber, dayWord, dueText, openingOf } from '../words'
import { Load, textButton } from './parts'

/** O botão branco do cartão: o foco volta sempre para ele. */
export const MAIN = '[data-main]'

/** Para onde passa, dito no botão. */
const shortDay = (day: string, today: string) => {
  const away = daysBetween(today, day)
  return away === 0 ? 'hoje' : away === 1 ? 'amanhã' : dayWord(day)
}

type DecideProps = {
  review: Review
  decide: Decide
  best: string
  /** O motivo da sugestão: livre, a mais leve. */
  why: string
  phone: boolean
  /** Já houve uma decisão: o próximo bilhete sobe. */
  moved: boolean
  dragging: boolean
  over: string | null
  slip: RefObject<HTMLDivElement | null>
  onGrab: (event: ReactPointerEvent<HTMLElement>) => void
  onPass: (day: string) => void
  onAll: (button: HTMLElement) => void
  /** Depois de uma decisão sem dia, o foco vai para o botão branco. */
  onAct: (act: () => void) => void
  className?: string
}

/** O que falta decidir, uma coisa por vez. */
export function Decision({
  review,
  decide,
  best,
  why,
  phone,
  moved,
  dragging,
  over,
  slip,
  onGrab,
  onPass,
  onAll,
  onAct,
  className,
}: DecideProps) {
  const { queue, fitting } = decide
  const { today, coming } = review
  const item = queue[0] as Pending
  const next = queue[1]
  const acts: { key: string; label: string; Icon: (props: IconProps) => ReactNode; run: () => void }[] = [
    { key: 'feito', label: 'Já fiz', Icon: IconCheck, run: () => onAct(() => decide.done(item)) },
    ...(fitting
      ? []
      : [
          {
            key: 'semdata',
            label: 'Sem data',
            Icon: IconNoDate,
            run: () => onAct(() => decide.release(item)),
          },
        ]),
    { key: 'exclui', label: 'Excluir', Icon: IconTrash, run: () => onAct(() => decide.remove(item)) },
    ...(next ? [{ key: 'pula', label: 'Pular', Icon: IconSkip, run: () => decide.skip(item) }] : []),
  ]

  return (
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- só segura a tecla presa; quem age são os botões
    <section
      aria-label="Para decidir"
      onKeyDown={(event) => {
        // Enter segurado decidiria a fila inteira.
        if (event.repeat && (event.key === 'Enter' || event.key === ' ')) event.preventDefault()
      }}
      className={cn(
        'flex flex-col gap-2.5 md:grid md:grid-cols-2 md:content-start md:gap-x-6 md:gap-y-3 min-[73.75rem]:flex min-[73.75rem]:gap-3.5',
        dragging && 'z-10',
        className,
      )}
    >
      <Counter fitting={fitting} n={queue.length}>
        {fitting ? (
          <button type="button" className={textButton} onClick={() => onAct(decide.stop)}>
            Parar
          </button>
        ) : next ? (
          <button
            type="button"
            aria-haspopup="dialog"
            className={textButton}
            onClick={(e) => onAll(e.currentTarget)}
          >
            Ver todas
          </button>
        ) : null}
      </Counter>

      <div className="relative mb-3 h-[166px] md:col-start-2 md:row-span-3 md:row-start-1 md:h-auto md:min-h-[172px] min-[73.75rem]:flex-1">
        {queue.length > 2 ? (
          <i
            aria-hidden="true"
            className="absolute inset-0 translate-y-3 scale-[0.93] rounded-widget bg-deck-2 inset-ring inset-ring-line"
          />
        ) : null}
        {next ? (
          <i
            aria-hidden="true"
            className="absolute inset-0 translate-y-1.5 scale-[0.965] rounded-widget bg-deck-1 inset-ring inset-ring-line"
          />
        ) : null}
        {next ? <Slip key={next.key} item={next} review={review} under /> : null}
        <Slip
          key={item.key}
          item={item}
          review={review}
          ref={slip}
          onPointerDown={onGrab}
          className={cn(moved && 'animate-rise', dragging ? 'cursor-grabbing' : 'cursor-grab')}
        />
      </div>

      <Button
        data-main=""
        className="min-h-[50px]! text-[15px]!"
        onClick={(event) => (event.detail > 1 ? undefined : onPass(best))}
      >
        Passar para {shortDay(best, today)} <span className="text-[13px] font-medium opacity-75">{why}</span>
      </Button>

      {phone ? (
        <div role="group" aria-label="Outro dia" className="-mx-1.5 grid grid-cols-7 gap-1">
          {coming.map((day) => (
            <button
              key={day.day}
              type="button"
              data-drop={day.over ? undefined : day.day}
              disabled={day.over}
              onClick={(event) => (event.detail > 1 ? undefined : onPass(day.day))}
              className={cn(
                'relative flex min-h-16 cursor-pointer flex-col items-center gap-px rounded-control border-0 bg-fill px-0 pt-[7px] pb-1.5 text-[12.5px] text-fg-2 focus-visible:shadow-focus disabled:cursor-default disabled:opacity-40',
                over === day.day && 'inset-ring-[1.5px] inset-ring-lume-line',
              )}
            >
              {decide.landed?.day === day.day ? (
                <i
                  key={decide.landed.at}
                  aria-hidden="true"
                  className="absolute inset-0 animate-arrive rounded-control"
                />
              ) : null}
              <span className="sr-only">Passar para</span>{' '}
              <span className={day.day === today ? 'text-lume' : undefined}>{weekdayShort(day.day)}</span>{' '}
              <b className="font-display text-[16px] font-semibold text-fg-1 tabular">{dayNumber(day.day)}</b>
              <span className="sr-only">
                : {day.list.length ? count(day.list.length, 'marcada', 'marcadas') : 'livre'}
              </span>
              <span className="mt-0.5">
                <Load dots items={day.list} />
              </span>
            </button>
          ))}
        </div>
      ) : null}

      <div className="-mx-2 grid auto-cols-fr grid-flow-col min-[73.75rem]:-mt-1">
        {acts.map(({ key, label, Icon, run }) => (
          <button
            key={key}
            type="button"
            onClick={(event) => (event.detail > 1 && key !== 'pula' ? undefined : run())}
            className="flex min-h-14 cursor-pointer flex-col items-center justify-center gap-1 rounded-control border-0 bg-transparent px-0 text-[13px] font-medium text-fg-2 hover:bg-hover hover:text-fg-1 focus-visible:shadow-focus"
          >
            <Icon size={19} />
            {label}
          </button>
        ))}
      </div>
    </section>
  )
}

function Counter({ fitting, n, children }: { fitting: boolean; n: number; children: ReactNode }) {
  return (
    <div className="flex min-h-[50px] items-center gap-4 min-[73.75rem]:min-h-[62px] min-[73.75rem]:max-[83.18rem]:gap-3">
      <Led text={String(n)} tone={fitting ? 'cool' : 'lume'} className="h-[46px] min-[83.1875rem]:h-[54px]" />
      <h2 className="m-0 min-w-0 flex-1 font-display text-[17px] leading-[1.22] font-medium tracking-[-0.02em] text-fg-2 min-[73.75rem]:text-[18px]">
        <span className="sr-only">{n}</span> {fitting ? 'sem data' : n === 1 ? 'atrasada' : 'atrasadas'}{' '}
        <span className="block font-semibold text-fg-1">{fitting ? 'esperando um dia' : 'para decidir'}</span>
      </h2>
      <div className="-mr-2">{children}</div>
    </div>
  )
}

/** O bilhete: a tarefa ou o marco, com a cor do espaço. */
function Slip({
  item,
  review,
  under = false,
  ref,
  onPointerDown,
  className,
}: {
  item: Pending
  review: Review
  under?: boolean
  ref?: RefObject<HTMLDivElement | null>
  onPointerDown?: (event: ReactPointerEvent<HTMLElement>) => void
  className?: string
}) {
  const { active } = useActiveWorkspaces()
  const { today, timeZone } = review
  const space = active.find((w) => w.id === item.workspaceId)
  const to =
    item.kind === 'task' ? `/tarefas?tarefa=${item.task.id}` : `/projetos/${item.milestone.project_id}`
  return (
    <div
      ref={ref}
      aria-hidden={under || undefined}
      onPointerDown={onPointerDown}
      style={{ '--c': space ? colorOf(space.color).css : 'var(--text-3)' } as React.CSSProperties}
      className={cn(
        'absolute inset-0 flex flex-col gap-2 rounded-widget px-[18px] pt-[17px] pb-[15px] slip select-none',
        under ? 'pointer-events-none z-1' : 'z-2',
        className,
      )}
    >
      <p className="m-0 flex items-center gap-2 text-[13px] text-code">
        <i aria-hidden="true" className="size-2 shrink-0 rounded-full bg-(--c)" />
        <span className="truncate">{item.place}</span>
      </p>
      <h3 className="m-0 line-clamp-3 shrink-0 font-display text-[20px] leading-[1.2] font-semibold tracking-[-0.03em] min-[73.75rem]:text-[22px]">
        {under ? (
          item.title
        ) : (
          <Link
            to={to}
            draggable={false}
            className="text-fg-1 no-underline hover:underline hover:decoration-1 hover:underline-offset-4 focus-visible:rounded-tag focus-visible:shadow-focus"
          >
            {item.title}
          </Link>
        )}
      </h3>
      {item.due ? (
        <p className="m-0 mt-auto text-[14px] font-semibold text-danger-soft">
          ! Venceu {dueText(item, today, timeZone)}
        </p>
      ) : (
        <p className="m-0 mt-auto text-[14px] font-medium text-code">
          Sem data
          {item.kind === 'task'
            ? `, ${ageText(localDateKey(new Date(item.task.created_at), timeZone), today)}`
            : ''}
        </p>
      )}
    </div>
  )
}

const capital = (text: string) => text.charAt(0).toLocaleUpperCase('pt-BR') + text.slice(1)

/** Nada mais para decidir: como a semana começa e o que ainda dá para fazer aqui. */
export function Decided({
  review,
  offer,
  written,
  onWrite,
  onFit,
  className,
}: {
  review: Review
  offer: number
  /** A semana já tem a linha dela. */
  written: boolean
  onWrite: () => void
  onFit: () => void
  className?: string
}) {
  const { coming, today } = review
  const first = coming.find((day) => !day.over)
  const opening = first ? openingOf(first.list) : null
  const name = first ? capital(shortDay(first.day, today)) : ''
  return (
    <section aria-label="Para decidir" className={cn('flex flex-col justify-center gap-4', className)}>
      <Led text="v" className="h-[66px] self-start" />
      <div>
        <h2 className="m-0 font-display text-[25px] leading-[1.14] font-semibold tracking-[-0.03em]">
          Semana decidida
        </h2>
        {first ? (
          <p className="m-0 mt-2 text-[14.5px] leading-normal text-fg-2">
            {opening ? (
              <>
                {name} {first.day === today ? 'ainda tem' : opening.time ? 'começa às ' : 'começa com'}{' '}
                {opening.time && first.day !== today ? (
                  <>
                    <b className="font-semibold text-fg-1">{opening.time}</b>, com{' '}
                  </>
                ) : null}
                <b className="font-semibold break-words text-fg-1">{opening.title}</b>
                {opening.time && first.day === today ? `, às ${opening.time}` : ''}.
              </>
            ) : (
              `${name} está livre.`
            )}
          </p>
        ) : null}
      </div>
      <Button data-main="" className="min-h-[50px]! text-[15px]!" onClick={onWrite}>
        {written ? 'Mudar a linha' : 'Escrever uma linha'}
      </Button>
      {offer ? (
        <Button variant="glass" onClick={onFit}>
          {offer === 1 ? 'Encaixar a sem data' : `Encaixar as ${offer} sem data`}
        </Button>
      ) : null}
    </section>
  )
}

/** Nada feito, nada atrasado, nada marcado. */
export function FirstWeek({
  space,
  onCreate,
  className,
}: {
  /** Com um espaço escolhido, só ele está em branco. */
  space: string | undefined
  onCreate: () => void
  className?: string
}) {
  return (
    <section aria-label="Para decidir" className={cn('flex flex-col justify-center gap-4', className)}>
      <div>
        <h2 className="m-0 font-display text-[25px] leading-[1.14] font-semibold tracking-[-0.03em] text-balance">
          {space ? `Nada em ${space} ainda` : 'Sua primeira semana está em branco'}
        </h2>
        <p className="m-0 mt-2 text-[14.5px] leading-normal text-fg-2">
          O que você concluir aparece no dia certo. O que atrasar passa por aqui, uma coisa por vez.
        </p>
      </div>
      <Button data-main="" className="min-h-[50px]! text-[15px]!" onClick={onCreate}>
        <IconPlus size={16} />
        Criar uma tarefa
      </Button>
    </section>
  )
}
