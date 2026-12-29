import { type ReactNode } from 'react'

import {
  IconBook,
  IconBriefcase,
  IconCode,
  IconHeart,
  IconHome,
  type IconProps,
  IconStar,
} from '@/components/ui'

import { type WorkspaceColor, type WorkspaceIcon } from './types'

/**
 * Classes por cor. Toda tela pinta um espaço por aqui: trocar a cor no banco muda a cor
 * em todo lugar. As classes ficam escritas por inteiro para o Tailwind encontrá-las; `css` é a
 * mesma cor para quem a mistura no estilo.
 */
export const workspaceColorClasses: Record<
  WorkspaceColor,
  { label: string; dot: string; glow: string; text: string; tint: string; css: string }
> = {
  cyan: {
    label: 'Ciano',
    dot: 'bg-cyan',
    glow: 'shadow-[0_0_10px_rgb(var(--rgb-cyan)/0.55)]',
    text: 'text-cyan-soft',
    tint: 'bg-cyan/12 inset-ring inset-ring-cyan/30',
    css: 'var(--cyan)',
  },
  blue: {
    label: 'Azul',
    dot: 'bg-accent',
    glow: 'shadow-[0_0_10px_rgb(var(--rgb-blue)/0.6)]',
    text: 'text-blue-soft',
    tint: 'bg-accent/14 inset-ring inset-ring-accent/32',
    css: 'var(--blue)',
  },
  violet: {
    label: 'Violeta',
    dot: 'bg-violet',
    glow: 'shadow-[0_0_10px_rgb(var(--rgb-violet)/0.6)]',
    text: 'text-violet-soft',
    tint: 'bg-violet/14 inset-ring inset-ring-violet/32',
    css: 'var(--violet)',
  },
  magenta: {
    label: 'Magenta',
    dot: 'bg-magenta',
    glow: 'shadow-[0_0_10px_rgb(var(--rgb-magenta)/0.55)]',
    text: 'text-magenta-soft',
    tint: 'bg-magenta/13 inset-ring inset-ring-magenta/32',
    css: 'var(--magenta)',
  },
}

export function colorOf(color: string): (typeof workspaceColorClasses)[WorkspaceColor] {
  return workspaceColorClasses[color as WorkspaceColor] ?? workspaceColorClasses.blue
}

export const workspaceIcons: Record<WorkspaceIcon, (props: IconProps) => ReactNode> = {
  home: IconHome,
  briefcase: IconBriefcase,
  code: IconCode,
  book: IconBook,
  heart: IconHeart,
  star: IconStar,
}

export const workspaceIconLabels: Record<WorkspaceIcon, string> = {
  home: 'Casa',
  briefcase: 'Trabalho',
  code: 'Código',
  book: 'Estudo',
  heart: 'Saúde',
  star: 'Destaque',
}
