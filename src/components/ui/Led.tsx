import { useMemo } from 'react'

import { cn } from '@/lib/cn'

/** Cada sinal em 5 por 7 pontos, linha a linha. O "v" é o visto de concluído, em 7 por 7. */
const GLYPHS: Record<string, string> = {
  0: '01110100011001110101110011000101110',
  1: '00100011000010000100001000010001110',
  2: '01110100010000100110010001000011111',
  3: '11111000100010000010000011000101110',
  4: '00010001100101010010111110001000010',
  5: '11111100001111000001000011000101110',
  6: '00110010001000011110100011000101110',
  7: '11111000010001000100010000100001000',
  8: '01110100011000101110100011000101110',
  9: '01110100011000101111000010001001100',
  '/': '00001000010001000100010001000010000',
  ':': '0010100',
  '.': '0000001',
  h: '10000100001011011001100011000110001',
  v: '0000000000000100000101000100010100000100000000000',
}
const ROWS = 7
const GLOW = { lume: 'led-glow', cool: 'led-glow-cool', late: 'led-glow-late' }

function dotsOf(text: string) {
  const dots: Array<{ x: number; y: number; on: boolean }> = []
  let x = 0
  for (const char of text) {
    const glyph = GLYPHS[char]
    if (!glyph) continue
    const width = glyph.length / ROWS
    for (let i = 0; i < glyph.length; i += 1)
      dots.push({ x: x + (i % width) + 0.5, y: Math.floor(i / width) + 0.5, on: glyph[i] === '1' })
    x += width + 1
  }
  return { dots, width: Math.max(1, x - 1) }
}

/**
 * Número em letreiro: só no que está vivo agora, um por cartão. Aceita algarismos, "/", ":", ".", "h" e
 * "v" (o visto).
 * Sem `label` é enfeite: o texto precisa estar escrito ao lado.
 */
export function Led({
  text,
  label,
  tone = 'lume',
  className,
}: {
  text: string
  label?: string
  /** `late` é atraso: o texto ao lado também precisa dizer. */
  tone?: keyof typeof GLOW
  /** A altura vem daqui (`h-[52px]`); a largura acompanha. */
  className: string
}) {
  const { dots, width } = useMemo(() => dotsOf(text), [text])
  return (
    <svg
      viewBox={`0 0 ${width} ${ROWS}`}
      fill="currentColor"
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={cn('w-auto max-w-full shrink-0', GLOW[tone], className)}
    >
      {dots.map((dot, i) => (
        <circle key={i} cx={dot.x} cy={dot.y} r={0.41} opacity={dot.on ? undefined : 0.09} />
      ))}
    </svg>
  )
}
