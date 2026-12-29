import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'

import { Button, ErrorState, SettingsPane, Skeleton } from '@/components/ui'

import { googleStatusKey, useGoogleConnection, useGoogleStatus } from '../google'
import { GoogleCalendarChoices } from './GoogleCalendarChoices'

const BACK: Record<string, string> = {
  conectado: 'Google Agenda conectado.',
  negado: 'Você não autorizou o acesso. Nada mudou.',
  permissao: 'Faltou marcar as permissões da agenda. Tente de novo e marque todas.',
  'sem-token': 'O Google não mandou a permissão para continuar conectado. Tente de novo.',
  estado: 'O pedido de conexão expirou. Tente de novo.',
  falha: 'Não deu para conectar agora. Tente de novo.',
}

/** Lê ?google=… da volta do Google, guarda a mensagem e limpa o endereço. */
function useReturnMessage(): string | null {
  const [params, setParams] = useSearchParams()
  const queryClient = useQueryClient()
  const [message] = useState(() => {
    const google = params.get('google')
    if (google === 'conectado') return BACK.conectado ?? null
    if (google === 'erro') return BACK[params.get('motivo') ?? 'falha'] ?? BACK.falha ?? null
    return null
  })
  useEffect(() => {
    if (!params.has('google')) return
    if (params.get('google') === 'conectado')
      void queryClient.invalidateQueries({ queryKey: googleStatusKey })
    setParams(
      (current) => {
        const next = new URLSearchParams(current)
        next.delete('google')
        next.delete('motivo')
        return next
      },
      { replace: true },
    )
  }, [params, queryClient, setParams])
  return message
}

export function GoogleCalendarSettings() {
  const status = useGoogleStatus()
  const { connect, disconnect } = useGoogleConnection()
  const message = useReturnMessage()

  return (
    <SettingsPane title="Google Agenda">
      {message ? (
        <p role="status" className="m-0 text-[14px] text-fg-1">
          {message}
        </p>
      ) : null}
      {status.isPending ? (
        <div className="flex flex-col gap-3" aria-label="Carregando conexão com o Google">
          <Skeleton className="h-5 w-64" />
          <Skeleton className="h-11 w-48" />
        </div>
      ) : status.isError ? (
        <ErrorState
          title="Não deu para ver a conexão com o Google"
          description="Confira a conexão e tente de novo."
          onRetry={() => void status.refetch()}
        />
      ) : !status.data.connected ? (
        <>
          <p className="m-0 text-[14px] text-fg-2">
            Veja seus eventos do Google aqui e mande tarefas com horário para a sua agenda. Você escolhe as
            agendas depois de conectar.
          </p>
          <div>
            <Button onClick={() => connect.mutate()} disabled={connect.isPending}>
              Conectar Google Agenda
            </Button>
          </div>
        </>
      ) : status.data.status === 'revoked' ? (
        <>
          <p className="m-0 text-[14px] font-semibold text-danger-fg">! O Google Agenda desconectou</p>
          <p className="m-0 text-[14px] text-fg-2">
            O acesso foi removido ou expirou. Conecte de novo para voltar a sincronizar.
          </p>
          <div className="flex flex-wrap gap-2.5">
            <Button onClick={() => connect.mutate()} disabled={connect.isPending}>
              Conectar de novo
            </Button>
            <Button variant="outline" onClick={() => disconnect.mutate()} disabled={disconnect.isPending}>
              Desconectar
            </Button>
          </div>
        </>
      ) : (
        <>
          <p className="m-0 text-[14px] text-fg-1">✓ Conectado como {status.data.email}</p>
          <GoogleCalendarChoices />
          <div>
            <Button variant="outline" onClick={() => disconnect.mutate()} disabled={disconnect.isPending}>
              Desconectar
            </Button>
          </div>
        </>
      )}
    </SettingsPane>
  )
}
