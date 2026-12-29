import { type ComponentType } from 'react'

import { type IconProps, makeIcon } from '@/components/ui/icons'

type CategoryIconOption = { label: string; Icon: ComponentType<IconProps> }

const OUTROS: CategoryIconOption = {
  label: 'Etiqueta',
  Icon: makeIcon(<path d="M4 5h7.5L20 13.5 13.5 20 4 11.5zM8 8.8h.01" />),
}

const ICONS: Record<string, CategoryIconOption> = {
  mercado: {
    label: 'Cesta',
    Icon: makeIcon(<path d="M4 9h16l-1.6 9a2 2 0 0 1-2 1.6H7.6a2 2 0 0 1-2-1.6zM8 9l3-5M16 9l-3-5" />),
  },
  restaurantes: {
    label: 'Talheres',
    Icon: makeIcon(<path d="M7 4v6a2.5 2.5 0 0 0 5 0V4M9.5 12.5V20M17 4c-2 1-2.5 3.5-2.5 6.5H17V20" />),
  },
  transporte: {
    label: 'Ônibus',
    Icon: makeIcon(
      <>
        <rect x="5" y="4" width="14" height="13" rx="3" />
        <path d="M5 11h14M8 20v-3M16 20v-3M8.5 14h.01M15.5 14h.01" />
      </>,
    ),
  },
  casa: { label: 'Casa', Icon: makeIcon(<path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z" />) },
  saude: {
    label: 'Coração',
    Icon: makeIcon(
      <path d="M12 20S4 15.2 4 9.4A4.4 4.4 0 0 1 12 7a4.4 4.4 0 0 1 8 2.4C20 15.2 12 20 12 20z" />,
    ),
  },
  compras: { label: 'Sacola', Icon: makeIcon(<path d="M6 8h12l1 12H5zM9 10V7a3 3 0 0 1 6 0v3" />) },
  lazer: {
    label: 'Controle',
    Icon: makeIcon(
      <>
        <rect x="3.5" y="7" width="17" height="11" rx="4" />
        <path d="M8 10.5v4M6 12.5h4M15.5 11.5h.01M17.5 14h.01" />
      </>,
    ),
  },
  estudo: {
    label: 'Livro',
    Icon: makeIcon(<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2zM4 21V5M8 7h7" />),
  },
  viagem: {
    label: 'Mala',
    Icon: makeIcon(
      <>
        <rect x="4" y="8" width="16" height="12" rx="2.5" />
        <path d="M9 8V5h6v3M9 8v12M15 8v12" />
      </>,
    ),
  },
  pet: {
    label: 'Pata',
    Icon: makeIcon(
      <path d="M12 12c-2.6 0-4.5 2.2-4.5 4.4 0 1.6 1.2 2.6 2.6 2.6.8 0 1.2-.3 1.9-.3s1.1.3 1.9.3c1.4 0 2.6-1 2.6-2.6 0-2.2-1.9-4.4-4.5-4.4zM5 10.5v.6M9 6v.8M15 6v.8M19 10.5v.6" />,
      2,
    ),
  },
  presente: {
    label: 'Presente',
    Icon: makeIcon(
      <path d="M4 9h16v4H4zM5.5 13V20h13v-7M12 9v11M12 9S10.5 4 8 5.2 9 9 12 9zM12 9s1.5-5 4-3.8S15 9 12 9z" />,
    ),
  },
  outros: OUTROS,
}

export const ICON_OPTIONS = Object.entries(ICONS).map(([value, { label }]) => ({ value, label }))

export const categoryIcon = (icon: string) => ICONS[icon] ?? OUTROS
