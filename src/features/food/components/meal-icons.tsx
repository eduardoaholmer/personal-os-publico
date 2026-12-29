import { IconFork, makeIcon } from '@/components/ui'

import { type MealIcon } from '../types'

const IconCup = makeIcon(
  <>
    <path d="M5 9h11v5.5a4.5 4.5 0 0 1-4.5 4.5h-2A4.5 4.5 0 0 1 5 14.5z" />
    <path d="M16 10.5h1.5a2.5 2.5 0 0 1 0 5h-1.7M8.5 3.5v2M12 3.5v2" />
  </>,
)
const IconApple = makeIcon(
  <path d="M12 8c-2.2-1.6-6.5-.9-6.5 4.2 0 4 2.8 7.3 4.7 7.3.8 0 1.2-.4 1.8-.4s1 .4 1.8.4c1.9 0 4.7-3.3 4.7-7.3 0-5.1-4.3-5.8-6.5-4.2zM12 8c0-2 .8-3.5 2.5-4" />,
)
const IconMoon = makeIcon(<path d="M19.5 14.2A7.8 7.8 0 0 1 9.8 4.5a7.8 7.8 0 1 0 9.7 9.7z" />)
/** Trocar por outra sugestão. */
export const IconSwap = makeIcon(<path d="M19 12a7 7 0 1 1-2.1-5M19 3.5V7.5h-4" />)
/** Descongelar de véspera. */
export const IconCold = makeIcon(<path d="M12 3.5v17M4.6 7.8l14.8 8.4M4.6 16.2l14.8-8.4" />, 2)

export const MEAL_ICONS: Record<MealIcon, { Icon: typeof IconFork; name: string }> = {
  cafe: { Icon: IconCup, name: 'Xícara' },
  prato: { Icon: IconFork, name: 'Talheres' },
  fruta: { Icon: IconApple, name: 'Fruta' },
  lua: { Icon: IconMoon, name: 'Lua' },
}
