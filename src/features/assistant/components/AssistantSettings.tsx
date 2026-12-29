import { useState } from 'react'

import { Button, ErrorState, SettingsPane, Skeleton, toast } from '@/components/ui'
import { useTimeZone } from '@/features/profile'
import { localDateKey, shortDate } from '@/lib/dates'

import { type Grant } from '../api'
import { CLAUDE_CONNECTORS, connectorAddress } from '../claude'
import { useDisconnect, useGrants } from '../hooks'
import { Reach } from './Reach'

/** Preferências: ligar o Personal OS ao Claude da pessoa e ver o que está ligado. */
export function AssistantSettings() {
  const grants = useGrants()
  const connected = Boolean(grants.data?.length)

  return (
    <SettingsPane title="Claude" now={connected ? '✓ Conectado' : null}>
      {grants.isPending ? (
        <div className="flex flex-col gap-3" role="status">
          <span className="sr-only">Carregando a conexão com o Claude…</span>
          <Skeleton className="h-5 w-64" />
          <Skeleton className="h-11 w-full" />
        </div>
      ) : grants.isError && !grants.data ? (
        <ErrorState
          title="Não deu para ver a conexão com o Claude"
          description="Confira a conexão e tente de novo."
          onRetry={() => void grants.refetch()}
        />
      ) : connected ? (
        <Connected grants={grants.data ?? []} />
      ) : (
        <HowTo />
      )}
    </SettingsPane>
  )
}

function Connected({ grants }: { grants: Grant[] }) {
  const timeZone = useTimeZone()
  const disconnect = useDisconnect()
  const today = localDateKey(new Date(), timeZone)
  return (
    <>
      <p className="m-0 max-w-[60ch] text-[14px] text-fg-2">
        Pergunte no Claude “como está meu dia?” ou peça “cria uma tarefa para sexta”.
      </p>
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {grants.map((grant) => {
          const since = shortDate(localDateKey(new Date(grant.since), timeZone), Number(today.slice(0, 4)))
          return (
            <li key={grant.clientId} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
              <span className="min-w-0 text-[14px] break-words text-fg-1">
                {grant.name} <span className="text-fg-2">desde {since}</span>
              </span>
              <Button
                variant="outline"
                size="sm"
                aria-label={`Desconectar ${grant.name}, desde ${since}`}
                disabled={disconnect.isPending}
                onClick={() => disconnect.mutate(grant.clientId)}
              >
                Desconectar
              </Button>
            </li>
          )
        })}
      </ul>
      <Reach as="h3" />
    </>
  )
}

const step = 'flex gap-3 text-[14px] text-fg-2'
const number = 'w-4 shrink-0 font-display font-semibold text-fg-1 tabular'

function HowTo() {
  const address = connectorAddress(import.meta.env.VITE_SUPABASE_URL ?? '')
  const [copied, setCopied] = useState(false)

  async function copy() {
    try {
      await navigator.clipboard.writeText(address)
      setCopied(true)
    } catch {
      toast({ message: 'Não deu para copiar', detail: 'Segure o endereço e copie à mão.' })
    }
  }

  return (
    <>
      <p className="m-0 max-w-[60ch] text-[14px] text-fg-2">
        Converse com seus dados no Claude que você já usa, sem pagar nada a mais.
      </p>
      <ol className="m-0 flex list-none flex-col gap-3.5 p-0">
        <li className={step}>
          <span className={number}>1</span>
          <div className="min-w-0 flex-1">
            Copie este endereço:
            <div className="mt-1.5 flex flex-wrap items-center gap-2.5">
              <code className="min-w-0 font-mono break-all text-code text-fg-1 select-all">{address}</code>
              <Button variant="glass" size="sm" onClick={() => void copy()}>
                {copied ? '✓ Copiado' : 'Copiar'}
              </Button>
              <span role="status" className="sr-only">
                {copied ? 'Endereço copiado' : ''}
              </span>
            </div>
          </div>
        </li>
        <li className={step}>
          <span className={number}>2</span>
          <span className="min-w-0 flex-1">
            Abra os{' '}
            <a
              href={CLAUDE_CONNECTORS}
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-link underline underline-offset-4"
            >
              conectores do Claude
            </a>{' '}
            no computador, adicione um conector personalizado e cole o endereço. O plano grátis aceita um.
          </span>
        </li>
        <li className={step}>
          <span className={number}>3</span>
          <span className="min-w-0 flex-1">Toque em Conectar no Claude e confirme aqui.</span>
        </li>
      </ol>
      <Reach as="h3" />
    </>
  )
}
