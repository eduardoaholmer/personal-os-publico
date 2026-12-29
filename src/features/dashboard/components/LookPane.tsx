import { useNavigate } from 'react-router'

import { Button } from '@/components/ui'
import { type Notice } from '@/lib/notice'

import { Block } from './parts'

/** "Vale olhar": o que pede uma decisão nos próximos dias. Sem nada para decidir, o bloco não existe. */
export function LookPane({ notices }: { notices: Notice[] }) {
  const navigate = useNavigate()
  return (
    <Block title="Vale olhar">
      <ul className="m-0 flex list-none flex-col p-0">
        {notices.map(({ key, text, detail, action }) => (
          <li
            key={key}
            className="flex items-center gap-3 border-t border-divider py-3 first:border-t-0 first:pt-0 last:pb-0"
          >
            <span
              aria-hidden="true"
              className="grid size-[38px] shrink-0 place-items-center rounded-[13px] bg-fill-strong font-bold text-warning-fg"
            >
              !
            </span>
            <p className="m-0 min-w-0 flex-1 text-[14.5px] leading-snug font-medium break-words">
              {text}
              <span className="block text-[13px] font-normal text-fg-3">{detail}</span>
            </p>
            <Button
              size="sm"
              variant="glass"
              aria-label={`${action.label}: ${text}`}
              onClick={() => ('to' in action ? void navigate(action.to) : action.run())}
            >
              {action.label}
            </Button>
          </li>
        ))}
      </ul>
    </Block>
  )
}
