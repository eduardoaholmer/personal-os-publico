import { type ReactNode } from 'react'
import { Link } from 'react-router'

import { Button } from '@/components/ui'
import { localTime } from '@/lib/dates'
import { useOnline } from '@/lib/sync/useOnline'

import { GoogleReadError } from '../google'
import { type GoogleFeed } from '../hooks'

function Banner({ text, detail, action }: { text: string; detail?: string; action?: ReactNode }) {
  return (
    <div role="status" className="flex flex-wrap items-center gap-3 rounded-card px-4 py-3 glass">
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <p className="m-0 text-ui font-semibold">{text}</p>
        {detail ? <p className="m-0 text-caption text-fg-2">{detail}</p> : null}
      </div>
      {action}
    </div>
  )
}

/** Estado da leitura do Google acima do calendário. Sem conexão com o Google, nada aparece. */
export function GoogleBanner({ google, timeZone }: { google: GoogleFeed; timeZone: string }) {
  const online = useOnline()
  const { events } = google
  if (!google.connected) return null

  const reconnect =
    google.revoked || (events.error instanceof GoogleReadError && events.error.kind === 'reconnect')
  if (reconnect)
    return (
      <Banner
        text="! O Google Agenda desconectou"
        detail="Conecte de novo para ver seus eventos e manter a agenda em dia."
        action={
          <Link
            to="/preferencias"
            className="inline-flex min-h-11 items-center rounded-control px-4 text-ui font-semibold glass hover:bg-hover focus-visible:shadow-focus"
          >
            Conectar de novo
          </Link>
        }
      />
    )
  if (!google.enabled) return null

  const retry = (
    <Button variant="glass" size="sm" onClick={() => void events.refetch()}>
      Tentar de novo
    </Button>
  )
  if (!online)
    return events.data ? (
      <Banner text={`Google Agenda atualizado às ${localTime(new Date(events.dataUpdatedAt), timeZone)}`} />
    ) : (
      <Banner text="Os eventos do Google aparecem quando houver conexão" />
    )
  if (events.isError) return <Banner text="! Não deu para ler o Google Agenda" action={retry} />
  if (events.data?.partial) return <Banner text="! Algumas agendas do Google não carregaram" action={retry} />
  return null
}
