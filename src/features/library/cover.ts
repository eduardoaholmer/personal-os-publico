import { type WorkspaceColor } from '@/features/workspaces'
import { seedOf } from '@/lib/draws'
import { type LinkMedium } from '@/lib/web-links'

/**
 * A capa de um link, desenhada pelo app. O tipo dá a forma (revista, tela ou disco), o espaço dá a cor, e o
 * padrão sai do id. Nada é buscado no site: ninguém fica sabendo o que a pessoa guardou.
 */
export type Tones = { ground: string; ink: string; first: string; second: string; third: string }

const INK = 'var(--cover-ink)'
const ICE = 'var(--cover-ice)'

/** As cores de cada capa: a do espaço, em quatro combinações. */
export function tonesOf(id: string, color: WorkspaceColor): Tones {
  const [mid, light, deep] = [1, 2, 3].map((n) => `var(--cover-${color}-${n})`) as [string, string, string]
  const all: Tones[] = [
    { ground: light, ink: INK, first: mid, second: deep, third: ICE },
    { ground: mid, ink: INK, first: deep, second: light, third: ICE },
    { ground: deep, ink: 'var(--cover-on-deep)', first: mid, second: light, third: INK },
    { ground: ICE, ink: INK, first: mid, second: deep, third: light },
  ]
  return all[seedOf(`${id}cor`) % all.length] as Tones
}

/** O espaço do título em cada capa e o corpo da letra, tudo em centésimos da largura da capa. */
const ROOM: Record<LinkMedium, { width: number; height: number; max: number; min: number }> = {
  read: { width: 84, height: 48, max: 16.5, min: 8.6 },
  watch: { width: 87, height: 27, max: 11.5, min: 8.4 },
  listen: { width: 84, height: 38, max: 14, min: 8.6 },
}
const TRACKING = 0.035
const LEADING = 1.1
const FONT = '700 100px "Manrope Variable", Manrope, sans-serif'

let pen: CanvasRenderingContext2D | null | undefined
/** A largura do texto quando a letra tem 1 de corpo. Onde não dá para medir, uma média. */
function widthOf(text: string): number {
  if (pen === undefined) pen = document.createElement('canvas').getContext('2d')
  if (!pen) return text.length * 0.55
  pen.font = FONT
  return pen.measureText(text).width / 100 - text.length * TRACKING
}

const known = new Map<string, { size: number; lines: number }>()
/** O maior corpo em que o título cabe antes do desenho, e em quantas linhas. */
export function fitTitle(title: string, medium: LinkMedium, fontReady: boolean) {
  const key = `${medium}${title}`
  const before = known.get(key)
  if (before) return before
  const { width, height, max, min } = ROOM[medium]
  const words = title.split(/\s+/).map(widthOf)
  const space = widthOf('a a') - widthOf('aa')
  const longest = Math.max(...words)
  let size = max
  let lines = 1
  for (; ; size = Math.max(min, size - 0.3)) {
    let filled = 0
    lines = 1
    for (const word of words) {
      if (filled && filled + word * size > width) {
        lines += 1
        filled = 0
      }
      filled += (word + space) * size
    }
    if (size <= min || (lines * size * LEADING <= height && longest * size <= width)) break
  }
  const fit = {
    size: Number(size.toFixed(1)),
    lines: Math.max(1, Math.min(lines, Math.floor((height + 4) / (size * LEADING)))),
  }
  if (fontReady) known.set(key, fit)
  return fit
}

/** Avisa quando a fonte dos títulos chega: antes disso, a medida sai com outra letra. */
export function watchFont(changed: () => void): () => void {
  let on = true
  void document.fonts?.load(FONT).then(() => {
    if (on) changed()
  })
  return () => {
    on = false
  }
}
export const isFontReady = () => document.fonts?.check(FONT) ?? true
