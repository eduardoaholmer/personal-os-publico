import { type CSSProperties, type KeyboardEvent, type RefObject, useId, useMemo, useRef } from 'react'

import { cn } from '@/lib/cn'
import { useWidth } from '@/lib/useWidth'

import { endsText } from '../describe'
import { type Ball, placeBalls, rampX, rampY, type Scene, sceneOf } from '../ramp'
import { type Spaces, tintOf } from '../spaces'
import { type TrashItem } from '../types'
import { PaperBall } from './parts'

/** Os itens descendo até o dia em que somem. Cada bolinha é um botão; as setas andam entre elas. */
export function Ramp({
  items,
  spaces,
  open,
  beside,
  picked,
  onOpen,
}: {
  items: TrashItem[]
  spaces: Spaces
  open: string | undefined
  /** A folha aberta fica à direita, dentro da cena. */
  beside: boolean
  /** A bolinha aberta, para o painel saber de onde sair. */
  picked: RefObject<HTMLButtonElement | null>
  onOpen: (key: string) => void
}) {
  const box = useRef<HTMLDivElement>(null)
  const width = useWidth(box)
  const scene = useMemo(() => sceneOf(width, beside), [width, beside])
  const { balls, hidden } = useMemo(
    () => (width ? placeBalls(scene, items) : { balls: [], hidden: 0 }),
    [scene, items, width],
  )
  const byKey = new Map(items.map((item) => [item.key, item]))
  // Da mais velha para a mais nova, como na lista.
  const first = balls.some((ball) => ball.key === open) ? open : balls[0]?.key

  function walk(event: KeyboardEvent<HTMLElement>) {
    const step = { ArrowRight: -1, ArrowUp: 1, ArrowLeft: 1, ArrowDown: -1 }[event.key]
    if (!step) return
    const all = [...event.currentTarget.querySelectorAll<HTMLElement>('button')]
    const at = all.indexOf(document.activeElement as HTMLElement)
    if (at < 0) return
    event.preventDefault()
    all[(at + step + all.length) % all.length]?.focus()
  }

  return (
    <div ref={box} data-scene="" className="relative" style={{ height: scene.height }}>
      {width ? <Ground scene={scene} /> : null}
      {/* eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- as setas andam entre as bolinhas, que são botões */}
      <ul aria-label="Itens na rampa" onKeyDown={walk} className="m-0 list-none p-0">
        {balls.map((ball) => {
          const item = byKey.get(ball.key)
          return item ? (
            <li key={ball.key} className="contents">
              <BallButton
                ball={ball}
                item={item}
                tint={tintOf(spaces, item.row.workspace_id)}
                pressed={ball.key === open}
                inTab={ball.key === first}
                buttonRef={ball.key === open ? picked : undefined}
                onOpen={onOpen}
              />
            </li>
          ) : null
        })}
      </ul>
      {hidden ? (
        <p className="absolute bottom-2.5 left-[18px] m-0 text-[12.5px] text-fg-2 md:left-7">
          {hidden === 1 ? 'Mais 1 na lista' : `Mais ${hidden} na lista`}
        </p>
      ) : null}
    </div>
  )
}

function BallButton({
  ball: { x, y, r },
  item,
  tint,
  pressed,
  inTab,
  buttonRef,
  onOpen,
}: {
  ball: Ball
  item: TrashItem
  tint: string
  pressed: boolean
  /** Só uma entra na ordem do Tab; as outras vêm pelas setas. */
  inTab: boolean
  buttonRef: RefObject<HTMLButtonElement | null> | undefined
  onOpen: (key: string) => void
}) {
  const { Icon } = item
  return (
    <button
      ref={buttonRef}
      type="button"
      data-ball={item.key}
      title={item.title}
      aria-label={`${item.title}, ${item.type.toLocaleLowerCase('pt-BR')}, ${endsText(item.left)}`}
      aria-pressed={pressed}
      tabIndex={inTab ? 0 : -1}
      onClick={() => onOpen(item.key)}
      className={cn(
        'absolute top-0 left-0 cursor-pointer rounded-full border-0 bg-transparent p-0 paper-ball transition-[translate,filter] duration-700 ease-glass focus-visible:shadow-focus',
        // As do fim da rampa são menores que o dedo.
        'before:absolute before:top-1/2 before:left-1/2 before:size-11 before:-translate-1/2 before:rounded-full',
        pressed
          ? 'z-2 after:absolute after:-inset-[5px] after:rounded-full after:border-2 after:border-ball-ring'
          : 'z-1',
      )}
      style={
        {
          width: r * 2,
          height: r * 2,
          translate: `${(x - r).toFixed(1)}px ${(y - r).toFixed(1)}px`,
          '--c': tint,
        } as CSSProperties
      }
    >
      <PaperBall seed={item.key} turn={Math.round((x / r) * 57)} />
      <Icon size={r * 0.88} strokeWidth={2.1} className="absolute inset-0 m-auto text-ball-icon" />
    </button>
  )
}

/** O chão da cena: a rampa com um traço por dia, ou a escada com um degrau por semana. */
function Ground({ scene }: { scene: Scene }) {
  const id = useId()
  const { width, height } = scene
  const floor = `url(#${id}-floor)`
  const line = `url(#${id}-line)`
  const hole = `url(#${id}-hole)`
  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      aria-hidden="true"
      className="absolute inset-0 size-full text-[12.5px] font-medium"
    >
      <defs>
        <linearGradient id={`${id}-floor`}>
          <stop offset="0" style={{ stopColor: 'var(--ramp-1)' }} />
          <stop offset="0.7" style={{ stopColor: 'var(--ramp-2)' }} />
          <stop offset="1" style={{ stopColor: 'var(--ramp-3)' }} />
        </linearGradient>
        <linearGradient id={`${id}-line`}>
          <stop offset="0" style={{ stopColor: 'var(--lume)' }} />
          <stop offset="0.06" style={{ stopColor: 'var(--blue-soft)' }} />
          <stop offset="0.76" style={{ stopColor: 'var(--agenda-bar)', stopOpacity: 0.75 }} />
          <stop offset="1" style={{ stopColor: 'var(--danger-text)' }} />
        </linearGradient>
        <linearGradient id={`${id}-hole`} x2="0" y2="1">
          <stop offset="0" style={{ stopColor: 'var(--ramp-hole-1)' }} />
          <stop offset="1" style={{ stopColor: 'var(--ramp-hole-2)' }} />
        </linearGradient>
      </defs>
      {scene.kind === 'stairs' ? (
        <Stairs scene={scene} floor={floor} line={line} hole={hole} />
      ) : (
        <Slope scene={scene} floor={floor} line={line} hole={hole} />
      )}
    </svg>
  )
}

type Paint = { floor: string; line: string; hole: string }
const word = { now: 'fill-lume font-semibold', end: 'fill-danger-soft font-semibold', plain: 'fill-fg-3' }

function Stairs({ scene, floor, line, hole }: Paint & { scene: Extract<Scene, { kind: 'stairs' }> }) {
  const { width, height, x0, step, tops } = scene
  const [first = 0] = tops
  const last = tops.at(-1) ?? first
  const end = x0 + 4 * step
  const edge = (i: number) => x0 + (i + 1) * step
  const names = ['Agora', '1 sem.', '2 sem.', 'No fim']
  return (
    <>
      <path
        d={`M0 ${first}${tops.map((_, i) => `H${edge(i)}V${tops[i + 1] ?? height}`).join('')}H0Z`}
        fill={floor}
      />
      <path d={`M${end} ${last}H${width}V${height}H${end}Z`} fill={hole} />
      <path
        d={`M0 ${first}${tops.map((_, i) => `H${edge(i)}${i < 3 ? `V${tops[i + 1]}` : ''}`).join('')}`}
        fill="none"
        stroke={line}
        strokeWidth={2.5}
        strokeLinejoin="round"
      />
      {names.map((name, i) => (
        <text
          key={name}
          x={x0 + (i + 0.5) * step}
          y={(tops[i] ?? 0) + 24}
          textAnchor="middle"
          className={i === 0 ? word.now : i === 3 ? word.end : word.plain}
        >
          {name}
        </text>
      ))}
    </>
  )
}

const DAYS = Array.from({ length: 31 }, (_, day) => day)
const MARKS = [
  { day: 0, name: 'hoje', look: word.now },
  { day: 10, name: 'faltam 20 dias', look: word.plain },
  { day: 20, name: 'faltam 10 dias', look: word.plain },
  { day: 30, name: 'some', look: word.end },
]

function Slope({ scene, floor, line, hole }: Paint & { scene: Extract<Scene, { kind: 'ramp' }> }) {
  const { width, height, xb } = scene
  const curve = Array.from({ length: 61 }, (_, k) => k / 60)
    .map((age) => `${rampX(scene, age).toFixed(1)} ${rampY(scene, age).toFixed(1)}`)
    .join('L')
  const start = rampY(scene, 0) - 6
  const end = rampY(scene, 1)
  return (
    <>
      <path d={`M0 ${start}L${curve}V${height}H0Z`} fill={floor} />
      <path
        d={`M${xb} ${end}C${xb + 6} ${end + 20} ${xb + 4} ${height - 20} ${xb + 4} ${height}H${width}V${end + 8}Z`}
        fill={hole}
      />
      <path
        d={`M${width - 26} ${end + 6}H${width}`}
        strokeWidth={2.5}
        strokeLinecap="round"
        className="stroke-blue-soft opacity-50"
      />
      <path d={`M0 ${start}L${curve}`} fill="none" stroke={line} strokeWidth={2.5} strokeLinejoin="round" />
      {DAYS.map((day) => {
        const long = day % 5 === 0
        return (
          <path
            key={day}
            d={`M${rampX(scene, day / 30)} ${rampY(scene, day / 30) + 9}v${long ? 11 : 5}`}
            strokeWidth={1.6}
            strokeLinecap="round"
            strokeOpacity={long ? 0.6 : 0.28}
            className={day > 23 ? 'stroke-danger-fg' : 'stroke-fg-2'}
          />
        )
      })}
      {MARKS.map(({ day, name, look }) => (
        <text
          key={day}
          x={rampX(scene, day / 30)}
          y={rampY(scene, day / 30) + 38}
          textAnchor="middle"
          className={look}
        >
          {name}
        </text>
      ))}
    </>
  )
}
