import { type ReactNode, type SVGProps } from 'react'

export type IconProps = Omit<SVGProps<SVGSVGElement>, 'children'> & {
  size?: number
  strokeWidth?: number
}

/** Ícones de traço do canvas (24 × 24, cor herdada de `currentColor`). Sempre decorativos. */
export function makeIcon(children: ReactNode, defaultStroke = 1.7) {
  function Icon({ size = 18, strokeWidth = defaultStroke, ...props }: IconProps) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        focusable="false"
        {...props}
      >
        {children}
      </svg>
    )
  }
  return Icon
}

export const IconSearch = makeIcon(
  <>
    <circle cx="11" cy="11" r="6.5" />
    <path d="M16 16l4.5 4.5" />
  </>,
)
export const IconCheck = makeIcon(<path d="M5 12l5 5 9-10" />, 2)
export const IconClose = makeIcon(<path d="M6 6l12 12M18 6L6 18" />, 2.4)
export const IconTasks = makeIcon(<path d="M4 5h16v14H4zM8 12l3 3 5-6" />)
export const IconDashboard = makeIcon(<path d="M4 4h7v7H4zM13 4h7v4h-7zM13 10h7v10h-7zM4 13h7v7H4z" />)
export const IconWarning = makeIcon(
  <path d="M12 8v5M12 16.5h.01M10.3 3.9L2 18a2 2 0 0 0 1.7 3h16.6a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" />,
  2,
)
export const IconAlertCircle = makeIcon(
  <>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7.5v5.5M12 16.5h.01" />
  </>,
  2,
)
export const IconCloud = makeIcon(
  <path d="M7 18h10a4 4 0 0 0 .6-8 6 6 0 0 0-11.6 1.5A3.3 3.3 0 0 0 7 18z" />,
  1.9,
)
export const IconCloudOff = makeIcon(
  <path d="M3 3l18 18M8.5 8.6A6 6 0 0 0 6 11.5 3.3 3.3 0 0 0 7 18h10.5M20.3 16.4A4 4 0 0 0 17.6 10a6 6 0 0 0-7.4-4.8" />,
  1.8,
)
export const IconBell = makeIcon(<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0" />, 1.8)
export const IconNote = makeIcon(<path d="M6 3h9l4 4v14H6zM14 3v5h5M9 13h7M9 17h5" />, 1.8)
export const IconMail = makeIcon(
  <>
    <rect x="3" y="5" width="18" height="14" rx="3" />
    <path d="M4 7l8 6 8-6" />
  </>,
  1.8,
)
export const IconHome = makeIcon(<path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z" />)
export const IconProjects = makeIcon(<path d="M4 5h4v14H4zM10 5h4v9h-4zM16 5h4v6h-4z" />)
export const IconWorkout = makeIcon(<path d="M6 8v8M3 10v4M18 8v8M21 10v4M6 12h12" />, 1.8)
export const IconHabit = makeIcon(
  <>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M8.5 12.2l2.4 2.4 4.6-5" />
  </>,
)
export const IconReview = makeIcon(<path d="M8 5H5v16h14V5h-3M8.5 3h7v4h-7zM8.5 14l2.5 2.5 4.5-5" />, 1.8)
export const IconPencil = makeIcon(<path d="M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4" />)
export const IconPlus = makeIcon(<path d="M12 5v14M5 12h14" />, 2.2)
export const IconMenu = makeIcon(<path d="M4 7h16M4 12h16M4 17h16" />, 1.9)
export const IconMore = makeIcon(
  <path d="M4 12a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0-3 0M10.5 12a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0-3 0M17 12a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0-3 0" />,
)
export const IconChevronUpDown = makeIcon(<path d="M8 10l4-4 4 4M8 14l4 4 4-4" />, 1.8)
export const IconChevronDown = makeIcon(<path d="M6 10l6 6 6-6" />, 1.8)
export const IconChevronRight = makeIcon(<path d="M10 6l6 6-6 6" />, 1.8)
export const IconChevronLeft = makeIcon(<path d="M14 6l-6 6 6 6" />, 1.8)
export const IconCalendar = makeIcon(<path d="M4 6h16v14H4zM4 10h16M8 3v5M16 3v5" />)
export const IconSettings = makeIcon(
  <>
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
  </>,
  1.6,
)
export const IconLogout = makeIcon(<path d="M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10" />, 1.8)
export const IconBriefcase = makeIcon(<path d="M4 8h16v11H4zM9 8V5h6v3M4 13h16" />)
export const IconCode = makeIcon(<path d="M9 7l-5 5 5 5M15 7l5 5-5 5" />, 1.8)
export const IconBook = makeIcon(<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2zM4 21V5M8 7h7" />)
export const IconHeart = makeIcon(
  <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" />,
)
export const IconStar = makeIcon(
  <path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z" />,
)
export const IconArrowUp = makeIcon(<path d="M12 19V5M6 11l6-6 6 6" />, 1.8)
export const IconArrowDown = makeIcon(<path d="M12 5v14M6 13l6 6 6-6" />, 1.8)
export const IconArchive = makeIcon(<path d="M4 4h16v4H4zM5 8v12h14V8M10 12h4" />)
export const IconWallet = makeIcon(
  <path d="M5 7h13a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h11v3M20 11.5h-4a2 2 0 0 0 0 4h4" />,
)
export const IconEye = makeIcon(
  <>
    <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" />
    <circle cx="12" cy="12" r="2.8" />
  </>,
)
export const IconEyeOff = makeIcon(
  <path d="M4 4l16 16M9.5 5.8A9.6 9.6 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a16 16 0 0 1-3 3.7M6 7.8A15.6 15.6 0 0 0 2.5 12S6 18.5 12 18.5a9.4 9.4 0 0 0 4-.9M10 10.1a2.8 2.8 0 0 0 3.9 3.9" />,
)
export const IconDownload = makeIcon(<path d="M12 4v11M7.5 11l4.5 4.5 4.5-4.5M5 19.5h14" />)
/** Talheres: Alimentação. */
export const IconFork = makeIcon(
  <path d="M7 4v6a2.5 2.5 0 0 0 5 0V4M9.5 12.5V20M17 4c-2 1-2.5 3.5-2.5 6.5H17V20" />,
)
export const IconStudy = makeIcon(
  <path d="M12 6.5C10 5 7 4.5 4 5v13c3-.5 6 0 8 1.5 2-1.5 5-2 8-1.5V5c-3-.5-6 0-8 1.5zM12 6.5v13" />,
)
export const IconIdea = makeIcon(
  <path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z" />,
)
export const IconLibrary = makeIcon(
  <path d="M5 4h3.5v16H5zM8.5 4H12v16H8.5zM13.4 5.3l3.4-.9 3.9 15-3.4.9zM5 8h7" />,
)
export const IconLink = makeIcon(
  <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />,
)
/** Sai do app: abre em outra aba. */
export const IconExternal = makeIcon(<path d="M9 6H5.5v12.5H18V15M13 5h6v6M19 5l-8.5 8.5" />)
export const IconPlay = makeIcon(<path d="M8 5.5v13l10.5-6.5z" />)
export const IconPause = makeIcon(<path d="M9 6v12M15 6v12" />, 2.4)
export const IconArrowRight = makeIcon(<path d="M5 12h14M13 6l6 6-6 6" />)
export const IconTrash = makeIcon(
  <path d="M5 7h14M9.5 7V4.5h5V7M7 7l.8 12.5h8.4L17 7M10.2 10.5V16M13.8 10.5V16" />,
)
/** O calendário com um x: tirar a data. */
export const IconNoDate = makeIcon(
  <path d="M4 10h11M8.5 3.5v4M15.5 3.5v4M20 12V9a3.5 3.5 0 0 0-3.5-3.5h-9A3.5 3.5 0 0 0 4 9v7.5A3.5 3.5 0 0 0 7.5 20H12M15.5 15.5l5 5M20.5 15.5l-5 5" />,
)
/** Deixar para depois: volta para o fim da fila. */
export const IconSkip = makeIcon(<path d="M5 8.5h10a4 4 0 0 1 0 8H8M8 5.5l-3 3 3 3" />)
/** Um item que vira tarefa: o círculo de Tarefas com um "+". */
export const IconTurn = makeIcon(
  <>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M12 8.5v7M8.5 12h7" />
  </>,
  1.7,
)
/** Anexo: arquivo guardado num projeto. */
export const IconClip = makeIcon(
  <path d="M19 11l-7.3 7.3a4.2 4.2 0 0 1-6-6L13 5a2.8 2.8 0 0 1 4 4l-7.3 7.3a1.4 1.4 0 0 1-2-2l6.8-6.8" />,
)
/** Fechado: fica à parte do resto. */
export const IconLock = makeIcon(
  <>
    <rect x="5" y="10.5" width="14" height="9.5" rx="3" />
    <path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" />
  </>,
)
/** De volta para o lugar. */
export const IconRestore = makeIcon(<path d="M8.5 5l-4 4 4 4M5 9h9a5 5 0 0 1 0 10h-4" />)
