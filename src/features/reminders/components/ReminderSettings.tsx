import { Button, SettingsPane, Skeleton, Switch } from '@/components/ui'

import { useDevicePush } from '../hooks'

const TEXT = {
  off: 'Ligue para receber seus lembretes aqui, mesmo com o app fechado.',
  on: 'Seus lembretes chegam aqui, mesmo com o app fechado.',
  blocked:
    'As notificações do app estão bloqueadas. Libere nas configurações do navegador ou do aparelho e volte aqui.',
  install:
    'No iPhone e no iPad, os avisos só chegam com o app instalado. No Safari, toque em Compartilhar e em “Adicionar à Tela de Início”, e abra o app por lá.',
  unsupported: 'Este navegador não recebe avisos. Use outro navegador ou outro aparelho.',
}

/** Preferências: avisos neste aparelho. */
export function ReminderSettings() {
  const { state, busy, enable, disable, test } = useDevicePush()

  return (
    <SettingsPane
      title="Lembretes"
      now={state === 'on' ? '✓ Ligados aqui' : state === 'off' ? 'Desligados aqui' : null}
    >
      {state === 'checking' ? (
        <Skeleton className="h-11 w-64" />
      ) : (
        <>
          {state === 'on' || state === 'off' ? (
            <Switch
              label="Avisar neste aparelho"
              checked={state === 'on'}
              disabled={busy}
              onCheckedChange={(on) => void (on ? enable() : disable())}
            />
          ) : null}
          <p role="status" className="m-0 max-w-[60ch] text-[14px] text-fg-2">
            {TEXT[state]}
          </p>
          {state === 'on' ? (
            <div>
              <Button variant="glass" disabled={busy} onClick={() => void test()}>
                Enviar um teste
              </Button>
            </div>
          ) : null}
        </>
      )}
    </SettingsPane>
  )
}
