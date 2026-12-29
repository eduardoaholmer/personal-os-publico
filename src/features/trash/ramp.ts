import { KEEP_DAYS } from './describe'

type Point = [number, number]
export type Ball = { key: string; x: number; y: number; r: number }

/** No computador e no tablet, uma rampa; no celular, uma escada com um degrau por semana. */
export type Scene =
  | { kind: 'ramp'; width: number; height: number; xa: number; xb: number; ya: number; beside: boolean }
  | { kind: 'stairs'; width: number; height: number; x0: number; step: number; tops: readonly number[] }

/** Quantos dias cada degrau do celular guarda. */
const STAIR_DAYS = 7.6
const STAIR_R = 18.5
const STAIR_ROW = 36
/** O título fica em cima, e a folha aberta, à direita: nenhuma bolinha sobe até lá. */
const HEADING = 100
const SHEET = { width: 396, bottom: 300 }

export function sceneOf(width: number, beside: boolean): Scene {
  if (width < 600)
    return { kind: 'stairs', width, height: 330, x0: 18, step: (width - 62) / 4, tops: [214, 238, 262, 286] }
  return {
    kind: 'ramp',
    width,
    height: beside ? 480 : 430,
    xa: 54,
    xb: width - 112,
    ya: beside ? 262 : 236,
    beside,
  }
}

type Ramp = Extract<Scene, { kind: 'ramp' }>
type Stairs = Extract<Scene, { kind: 'stairs' }>

export const rampX = (scene: Ramp, age: number) => scene.xa + (scene.xb - scene.xa) * age
/** Quase plana no começo e íngreme no fim: os últimos dias passam depressa. */
export const rampY = (scene: Ramp, age: number) =>
  scene.ya + (scene.height - 74 - scene.ya) * (0.34 * age + 0.66 * age ** 2.3)

type Placed = { key: string; age: number }

/** Onde cada bolinha para. Entra primeiro a que some antes; as que não cabem ficam só na lista. */
export function placeBalls(scene: Scene, items: Placed[]): { balls: Ball[]; hidden: number } {
  const oldest = [...items].sort((a, b) => b.age - a.age)
  const balls = scene.kind === 'stairs' ? onStairs(scene, oldest) : onRamp(scene, oldest)
  return { balls, hidden: items.length - balls.length }
}

function onStairs(scene: Stairs, items: Placed[]): Ball[] {
  return scene.tops.flatMap((top, step) => {
    const room = 2 * Math.floor((top - HEADING) / STAIR_ROW)
    const own = items
      .filter((item) => Math.min(3, Math.floor((item.age * KEEP_DAYS) / STAIR_DAYS)) === step)
      .slice(0, room)
    const middle = scene.x0 + (step + 0.5) * scene.step
    return own.map((item, n) => {
      const alone = n === own.length - 1 && n % 2 === 0
      return {
        key: item.key,
        x: alone ? middle : middle + (n % 2 ? 19 : -19),
        y: top - STAIR_R - Math.floor(n / 2) * STAIR_ROW,
        r: STAIR_R,
      }
    })
  })
}

function onRamp(scene: Ramp, items: Placed[]): Ball[] {
  const balls: Ball[] = []
  const floor = (x: number, r: number) =>
    rampY(scene, Math.max(0, (x - scene.xa) / (scene.xb - scene.xa))) - r + 1
  const free = (x: number, y: number, r: number) =>
    balls.every((ball) => Math.hypot(ball.x - x, ball.y - y) >= ball.r + r - 2.5)
  const inside = (x: number, y: number, r: number) =>
    x >= 34 &&
    x <= scene.xb - 4 &&
    y - r >= (scene.beside && x + r > scene.width - SHEET.width ? SHEET.bottom : HEADING)

  /** Um lugar no chão a até `reach` do dia dela. */
  function onFloor(x0: number, r: number, reach: number) {
    for (let k = 0; k <= reach; k += 2)
      for (const x of [x0 + k, x0 - k]) {
        const y = floor(x, r)
        if (inside(x, y, r) && free(x, y, r)) return { x, y }
      }
    return null
  }
  /** Em cima de duas que já pararam, encostada nas duas. */
  function onPile(x0: number, r: number) {
    let best: { x: number; y: number; cost: number } | null = null
    for (const a of balls)
      for (const b of balls) {
        const d = Math.hypot(b.x - a.x, b.y - a.y)
        const [ra, rb] = [a.r + r - 1, b.r + r - 1]
        if (b.x <= a.x || d >= ra + rb) continue
        const along = (ra * ra - rb * rb + d * d) / (2 * d)
        const up = Math.sqrt(Math.max(0, ra * ra - along * along))
        const [ux, uy] = [(b.x - a.x) / d, (b.y - a.y) / d]
        const x = a.x + along * ux + up * uy
        const y = a.y + along * uy - up * ux
        const cost = Math.abs(x - x0)
        if (cost > 90 || (best && cost >= best.cost)) continue
        if (inside(x, y, r) && free(x, y, r)) best = { x, y, cost }
      }
    return best
  }

  for (const { key, age } of items) {
    const r = 28 - 7 * age
    const x0 = rampX(scene, age)
    const spot = onFloor(x0, r, 34) ?? onPile(x0, r) ?? onFloor(x0, r, 90)
    if (spot) balls.push({ key, x: spot.x, y: spot.y, r })
  }
  return balls
}

/** Um sorteio que dá sempre o mesmo resultado para o mesmo item. */
function luck(seed: string) {
  let s = [...seed].reduce((sum, char) => (sum * 31 + char.charCodeAt(0)) % 233_280, 7)
  return () => (s = (s * 9301 + 49_297) % 233_280) / 233_280
}

const EDGES = 11
const FOLDS = 5

/** Papel amassado: um contorno torto cortado em facetas, cada uma com a sua luz (0 é sombra, 1 é claro). */
export function crumple(seed: string): { d: string; light: number }[] {
  const next = luck(seed)
  const ring = (count: number, near: number, spread: number, wobble: number) =>
    Array.from({ length: count }, (_, k): Point => {
      const angle = (k / count) * Math.PI * 2 + next() * wobble
      const reach = near + next() * spread
      return [50 + reach * Math.cos(angle), 50 + reach * Math.sin(angle)]
    })
  const outer = ring(EDGES, 41, 8, 0.3)
  const inner = ring(FOLDS, 15, 11, 1)
  const facet = (points: Point[]) => {
    const middle = (axis: 0 | 1) => points.reduce((sum, point) => sum + point[axis], 0) / points.length
    const light = 0.5 + (50 - middle(0)) / 190 + (50 - middle(1)) / 120 + (next() - 0.5) * 0.26
    return {
      d: `M${points.map((point) => point.map((v) => v.toFixed(1)).join(' ')).join('L')}Z`,
      light: Math.min(1, Math.max(0.42, 0.42 + light * 0.66)),
    }
  }
  const nearest = (from: Point) =>
    inner.reduce((best, point) =>
      Math.hypot(point[0] - from[0], point[1] - from[1]) < Math.hypot(best[0] - from[0], best[1] - from[1])
        ? point
        : best,
    )
  return [
    facet(inner),
    ...outer.map((from, k) => {
      const to = outer[(k + 1) % EDGES] ?? from
      const [a, b] = [nearest(from), nearest(to)]
      return facet(a === b ? [from, to, a] : [from, to, b, a])
    }),
  ]
}
