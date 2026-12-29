import { useId } from 'react'

import { cn } from '@/lib/cn'

export type BrandMarkProps = {
  size?: number
  className?: string
}

/** Marca do Personal OS: quadrado de vidro com borda e núcleo no degradê ciano → azul → violeta. */
export function BrandMark({ size = 30, className }: BrandMarkProps) {
  const gradientId = `brand-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 30 30"
      aria-hidden="true"
      focusable="false"
      className={cn('shrink-0', className)}
    >
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style={{ stopColor: 'var(--cyan)' }} />
          <stop offset="0.5" style={{ stopColor: 'var(--blue)' }} />
          <stop offset="1" style={{ stopColor: 'var(--violet)' }} />
        </linearGradient>
      </defs>
      <rect
        x="1"
        y="1"
        width="28"
        height="28"
        rx="9"
        style={{ fill: 'var(--bg-2)' }}
        stroke={`url(#${gradientId})`}
        strokeWidth="1.5"
      />
      <circle cx="15" cy="15" r="5.5" fill={`url(#${gradientId})`} />
    </svg>
  )
}
