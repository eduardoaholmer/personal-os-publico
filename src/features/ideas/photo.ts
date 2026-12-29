import { type WorkspaceColor } from '@/features/workspaces'
import { drawsFrom, seedOf } from '@/lib/draws'

/**
 * A foto de uma ideia, desenhada pelo app. O lugar é da cor do espaço (mar, cidade, montanha, dunas) e o
 * resto sai do id: é sempre a mesma foto, em qualquer aparelho, sem guardar imagem nenhuma. Ela começa
 * escura e borrada e se revela a cada pergunta respondida.
 */
export type PhotoOf = {
  id: string
  color: WorkspaceColor
  /** 0: só o título; 3: revelada. */
  step: number
  /** Parada há tempo demais: a foto desbota. */
  faded: boolean
}

type Pen = CanvasRenderingContext2D
type Tones = { high: string; low: string; sun: string; far: string; mid: string; near: string }
type Scene = {
  c: Pen
  w: number
  h: number
  /** Um sorteio de 0 a 1, sempre na mesma ordem para o mesmo id. */
  r: () => number
  tones: Tones
  sun: { x: number; size: number }
  down: (from: number, to: number, ...colors: string[]) => CanvasGradient
}

/** As cores moram em `tokens.css`, várias por nome, separadas por espaço. */
const palettes = new Map<string, string[]>()
function palette(name: string): string[] {
  const known = palettes.get(name)
  if (known) return known
  const colors = getComputedStyle(document.documentElement).getPropertyValue(name).trim().split(/\s+/)
  palettes.set(name, colors)
  return colors
}
function tonesOf(color: WorkspaceColor): Tones {
  const [high = '', low = '', sun = '', far = '', mid = '', near = ''] = palette(`--photo-${color}`)
  return { high, low, sun, far, mid, near }
}

/** A cor com transparência. Aceita #abc, que é como o build às vezes encurta. */
function fade(hex: string, alpha: number): string {
  const raw = hex.replace('#', '')
  const full = raw.length === 3 ? [...raw].map((digit) => digit + digit).join('') : raw
  const [red, green, blue] = [0, 2, 4].map((at) => parseInt(full.slice(at, at + 2), 16))
  return `rgba(${red}, ${green}, ${blue}, ${alpha})`
}

const sheet = (w: number, h: number) =>
  Object.assign(document.createElement('canvas'), {
    width: Math.max(1, Math.round(w)),
    height: Math.max(1, Math.round(h)),
  })

/** Preenche dali para baixo, seguindo uma linha de altura. */
function ground({ c, w, h }: Scene, y: number, height: (x: number) => number, color: string) {
  c.beginPath()
  c.moveTo(0, h)
  for (let i = 0; i <= 60; i += 1) c.lineTo((i / 60) * w, y + height(i / 60))
  c.lineTo(w, h)
  c.closePath()
  c.fillStyle = color
  c.fill()
}
function shape(c: Pen, color: string | CanvasGradient, draw: () => void) {
  c.fillStyle = color
  c.beginPath()
  draw()
  c.fill()
}
const disc = (c: Pen, x: number, y: number, size: number) => c.arc(x, y, size, 0, Math.PI * 2)

function sea(scene: Scene) {
  const { c, w, h, r, tones, sun, down } = scene
  const y = h * 0.6
  c.fillStyle = down(y, h, tones.far, tones.mid, tones.near)
  c.fillRect(0, y, w, h - y)
  // O brilho do sol na água, mais apagado perto da praia.
  c.fillStyle = tones.sun
  for (let i = 0; i < 17; i += 1) {
    const k = i / 17
    const long = sun.size * (2.1 - k * 0.7) * (0.45 + r() * 0.75)
    c.globalAlpha = 0.85 - k * 0.7
    c.fillRect(
      sun.x - long / 2 + (r() - 0.5) * sun.size * k * 2,
      y + h * 0.012 + k ** 1.25 * (h - y),
      long,
      h * (0.006 + k * 0.007),
    )
  }
  c.globalAlpha = 1
  const left = r() < 0.5
  const reach = 0.3 + r() * 0.2
  const from = (x: number) => (left ? x : 1 - x)
  c.save()
  c.beginPath()
  c.rect(0, 0, w, y)
  c.clip()
  ground(
    scene,
    y,
    (x) => {
      const u = from(x)
      return u > reach ? h : -h * 0.17 * (1 - u / reach) ** 0.6 * (0.86 + 0.14 * Math.sin(u * 44))
    },
    tones.mid,
  )
  c.restore()
  ground(scene, h * 0.93, (x) => -h * 0.07 * Math.sin(from(x) * 3 + 0.2), tones.near)
  if (r() < 0.62) boat(scene, left ? w * 0.72 : w * 0.26, h * 0.66, h * 0.12)
}

function boat({ c, tones }: Scene, x: number, y: number, size: number) {
  const [, sail = ''] = palette('--photo-light')
  shape(c, sail, () => {
    c.moveTo(x, y - size)
    c.quadraticCurveTo(x + size * 0.62, y - size * 0.36, x + size * 0.54, y - size * 0.1)
    c.lineTo(x, y - size * 0.1)
  })
  c.globalAlpha = 0.72
  shape(c, sail, () => {
    c.moveTo(x - size * 0.05, y - size * 0.84)
    c.lineTo(x - size * 0.36, y - size * 0.1)
    c.lineTo(x - size * 0.05, y - size * 0.1)
  })
  c.globalAlpha = 1
  shape(c, tones.near, () => {
    c.moveTo(x - size * 0.46, y - size * 0.05)
    c.lineTo(x + size * 0.62, y - size * 0.05)
    c.lineTo(x + size * 0.42, y + size * 0.1)
    c.lineTo(x - size * 0.3, y + size * 0.1)
  })
}

function city({ c, w, h, r, tones }: Scene) {
  const rows = [
    { color: tones.far, base: 0.42, lit: 0, count: 11 },
    { color: tones.mid, base: 0.3, lit: 0.32, count: 8 },
    { color: tones.near, base: 0.16, lit: 0.5, count: 6 },
  ]
  for (const { color, base, lit, count } of rows) {
    let x = -w * 0.03
    while (x < w) {
      const long = (w / count) * (0.7 + r() * 0.7)
      const tall = h * (base + r() * 0.24)
      const y = h - tall
      const roof = r()
      c.fillStyle = color
      c.fillRect(x, y, long + 1, tall)
      const [at, end] = [x, x + long]
      if (roof < 0.28) shape(c, color, () => c.arc(at + long / 2, y + 0.5, long * 0.32, Math.PI, 0))
      else if (roof < 0.5) c.fillRect(at + long * 0.46, y - h * 0.08, Math.max(1, long * 0.06), h * 0.08)
      else if (roof < 0.7)
        shape(c, color, () => {
          c.moveTo(at, y + 1)
          c.lineTo(end, y - h * 0.05)
          c.lineTo(end, y + 1)
        })
      if (lit) {
        const step = h * 0.05
        c.fillStyle = tones.sun
        for (let yy = y + step * 0.9; yy < h - step * 0.5; yy += step * 1.25)
          for (let xx = x + step * 0.7; xx < end - step * 0.9; xx += step * 1.05)
            if (r() < lit * 0.62) {
              c.globalAlpha = 0.45 + r() * 0.5
              c.fillRect(xx, yy, step * 0.44, step * 0.62)
            }
        c.globalAlpha = 1
      }
      x += long + (r() < 0.3 ? w * 0.012 : 0)
    }
  }
}

function mountains({ c, w, h, r, tones, sun, down }: Scene) {
  /** Uma serra, com o lado do sol iluminado em cada pico. */
  const range = (y: number, tall: number, count: number, color: string, light: string) => {
    const points = Array.from({ length: count + 1 }, (_, i): [number, number] => [
      ((i + (i && i < count ? (r() - 0.5) * 0.6 : 0)) / count) * w,
      y - (i % 2 ? tall * (0.65 + r() * 0.5) : tall * r() * 0.3),
    ])
    shape(c, color, () => {
      c.moveTo(0, h)
      for (const [x, yy] of points) c.lineTo(x, yy)
      c.lineTo(w, h)
    })
    points.forEach(([x, yy], i) => {
      if (i % 2 === 0) return
      const [nx, ny] = points[sun.x < x ? i - 1 : i + 1] ?? [x, yy]
      const part = 0.36
      shape(c, light, () => {
        c.moveTo(x, yy)
        c.lineTo(x + (nx - x) * part, yy + (ny - yy) * part)
        c.lineTo(x + (nx - x) * part * 0.55, yy + (ny - yy) * part * 0.86)
        c.lineTo(x + (nx - x) * part * 0.1, yy + Math.abs(ny - yy) * part * 1.25)
      })
    })
  }
  const mist = (from: number, to: number, alpha: number) => {
    c.fillStyle = down(h * from, h * to, fade(tones.low, 0), fade(tones.low, alpha))
    c.fillRect(0, h * from, w, h * (to - from))
  }
  range(h * 0.7, h * 0.34, 4, tones.far, fade(tones.sun, 0.72))
  mist(0.46, 0.78, 0.55)
  range(h * 0.82, h * 0.24, 6, tones.mid, fade(tones.low, 0.33))
  mist(0.66, 0.92, 0.25)
  // Os pinheiros da frente, cada um em três andares.
  for (let x = -4; x < w + 4;) {
    const tall = h * (0.1 + r() * 0.13)
    const wide = tall * 0.44
    const top = h * 0.97 - tall
    const at = x
    for (const [drop, part] of [
      [0, 0.62],
      [0.3, 0.84],
      [0.56, 1],
    ] as const)
      shape(c, tones.near, () => {
        c.moveTo(at, top + tall * drop)
        c.lineTo(at + (wide / 2) * part, top + tall * (drop + 0.46))
        c.lineTo(at - (wide / 2) * part, top + tall * (drop + 0.46))
      })
    x += wide * (0.5 + r() * 0.7)
  }
  c.fillRect(0, h * 0.93, w, h)
}

function dunes(scene: Scene) {
  const { c, w, h, r, tones, sun, down } = scene
  const [, , warm = ''] = palette('--photo-light')
  const phase = r() * 6
  ground(scene, h * 0.66, (x) => -h * 0.09 * Math.sin(x * 4 + phase), tones.far)
  ground(scene, h * 0.75, (x) => -h * 0.13 * Math.sin(x * 3.1 + phase + 2), tones.mid)
  const x = w * (0.3 + r() * 0.4)
  const y = h * 0.66
  shape(c, tones.near, () => {
    c.moveTo(0, h)
    c.lineTo(0, h * 0.9)
    c.bezierCurveTo(x * 0.5, h * 0.9, x * 0.7, y, x, y)
    c.bezierCurveTo(x + w * 0.04, h * 0.8, w * 0.8, h * 0.84, w, h * 0.96)
    c.lineTo(w, h)
  })
  shape(c, down(y, h, warm, tones.mid), () => {
    c.moveTo(x, y)
    c.bezierCurveTo(x + w * 0.04, h * 0.8, w * 0.8, h * 0.84, w, h * 0.96)
    c.bezierCurveTo(w * 0.72, h * 0.9, x + w * 0.1, h * 0.92, x - w * 0.04, h)
    c.bezierCurveTo(x - w * 0.06, h * 0.86, x, h * 0.8, x, y)
  })
  if (r() < 0.75) palm(scene, w * (sun.x > w / 2 ? 0.16 : 0.8), h * 0.71, h * 0.2)
}

function palm({ c, h, tones }: Scene, x: number, y: number, tall: number) {
  c.strokeStyle = tones.near
  c.lineCap = 'round'
  c.lineWidth = h * 0.018
  c.beginPath()
  c.moveTo(x, y + h * 0.06)
  c.quadraticCurveTo(x + tall * 0.06, y - tall * 0.5, x + tall * 0.1, y - tall)
  c.stroke()
  c.lineWidth = h * 0.013
  for (const [dx, dy] of [
    [-0.55, -0.02],
    [-0.42, -0.34],
    [0.05, -0.4],
    [0.5, -0.3],
    [0.62, 0.04],
  ] as const) {
    c.beginPath()
    c.moveTo(x + tall * 0.1, y - tall)
    c.quadraticCurveTo(
      x + tall * (0.1 + dx * 0.6),
      y - tall + tall * (dy - 0.16),
      x + tall * (0.1 + dx),
      y - tall + tall * (dy + 0.16),
    )
    c.stroke()
  }
}

const PLACES: Record<WorkspaceColor, (scene: Scene) => void> = {
  cyan: sea,
  blue: city,
  violet: mountains,
  magenta: dunes,
}

/** A paisagem inteira, nítida: céu, sol ou lua, e o lugar. */
function landscape(c: Pen, { id, color }: PhotoOf, w: number, h: number) {
  const r = drawsFrom(Math.imul(seedOf(id) % 9973, 7919) + 13)
  const tones = tonesOf(color)
  const down: Scene['down'] = (from, to, ...colors) => {
    const gradient = c.createLinearGradient(0, from, 0, to)
    colors.forEach((tone, i) => gradient.addColorStop(i / (colors.length - 1), tone))
    return gradient
  }
  const night = r() < 0.36
  const x = w * (0.22 + r() * 0.56)
  const y = h * (night ? 0.22 + r() * 0.1 : 0.34 + r() * 0.16)
  const size = h * (night ? 0.075 : 0.1 + r() * 0.07)
  c.fillStyle = night
    ? down(0, h * 0.8, tones.near, tones.high, tones.far)
    : down(0, h * 0.74, tones.high, tones.far, tones.low)
  c.fillRect(0, 0, w, h)
  if (night) {
    const [star = ''] = palette('--photo-light')
    for (let i = 0; i < 34; i += 1)
      shape(c, fade(star, 0.25 + r() * 0.6), () => disc(c, r() * w, r() * h * 0.5, h * (0.002 + r() * 0.004)))
  }
  const halo = c.createRadialGradient(x, y, size * 0.6, x, y, h * 0.62)
  halo.addColorStop(0, fade(tones.sun, night ? 0.4 : 0.8))
  halo.addColorStop(0.28, fade(tones.sun, night ? 0.13 : 0.3))
  halo.addColorStop(1, fade(tones.sun, 0))
  c.fillStyle = halo
  c.fillRect(0, 0, w, h)
  shape(c, tones.sun, () => disc(c, x, y, size))
  PLACES[color]({ c, w, h, r, tones, sun: { x, size }, down })
}

/** Quantos pontos de largura a foto tem antes de ser ampliada de volta: é isso que borra. */
const BLUR = [11, 24, 62]
/** Quanto ela ainda está escura. */
const DARK = [0.46, 0.26, 0.07]

/** Borra reduzindo e ampliando aos poucos: pesa menos no celular que um filtro. */
function blur(source: HTMLCanvasElement, w: number, h: number, start: number): HTMLCanvasElement {
  let from = source
  for (let wide = start; ; wide = Math.min(w, wide * 1.7)) {
    const to = sheet(wide, (wide * h) / w)
    const c = to.getContext('2d')
    if (!c) return source
    c.imageSmoothingQuality = 'high'
    c.drawImage(from, 0, 0, to.width, to.height)
    from = to
    if (wide >= w) return to
  }
}

/** As últimas fotos prontas: voltar à tela não desenha tudo de novo. */
const ready = new Map<string, HTMLCanvasElement>()
const KEPT = 60

function develop(photo: PhotoOf, w: number, h: number): HTMLCanvasElement | null {
  const key = [photo.id, photo.color, photo.step, photo.faded, w, h].join()
  const known = ready.get(key)
  if (known) return known
  const raw = sheet(w, h)
  const out = sheet(w, h)
  const pen = raw.getContext('2d')
  const c = out.getContext('2d')
  if (!pen || !c) return null
  landscape(pen, photo, w, h)
  const start = BLUR[photo.step]
  c.drawImage(start ? blur(raw, w, h, start) : raw, 0, 0, w, h)
  const [dark = '', deep = '', dusk = '', gray = ''] = palette('--photo-veil')
  if (photo.faded) {
    c.globalCompositeOperation = 'saturation'
    c.fillStyle = fade(gray, 0.78)
    c.fillRect(0, 0, w, h)
    c.globalCompositeOperation = 'source-over'
    c.fillStyle = fade(dusk, 0.3)
    c.fillRect(0, 0, w, h)
  }
  const veil = DARK[photo.step]
  if (veil) {
    const shade = c.createLinearGradient(0, 0, w * 0.6, h)
    shade.addColorStop(0, fade(dark, veil))
    shade.addColorStop(1, fade(deep, veil * 0.72))
    c.fillStyle = shade
    c.fillRect(0, 0, w, h)
  }
  // O reflexo do papel brilhante.
  const [light = ''] = palette('--photo-light')
  const shine = c.createLinearGradient(0, 0, w, h)
  shine.addColorStop(0, fade(light, 0.13))
  shine.addColorStop(0.36, fade(light, 0.03))
  shine.addColorStop(0.361, fade(light, 0))
  c.fillStyle = shine
  c.fillRect(0, 0, w, h)
  ready.set(key, out)
  if (ready.size > KEPT) ready.delete(ready.keys().next().value as string)
  return out
}

/** Põe a foto no canvas da tela, no tamanho que ele tem. */
export function paint(canvas: HTMLCanvasElement, photo: PhotoOf) {
  const c = canvas.getContext('2d')
  const print = c && develop(photo, canvas.width, canvas.height)
  if (print) c.drawImage(print, 0, 0)
}
