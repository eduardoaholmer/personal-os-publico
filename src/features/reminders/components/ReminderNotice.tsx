import { Button } from '@/components/ui'

import { useDevicePush } from '../hooks'
import { reminderAt, type ReminderWhen } from '../options'

type Props = {
  when: ReminderWhen
  /** Minutos antes de cada lembrete do item. */
  before: number[]
  timeZone: string
  now: Date
  /** Item que se repete: se este horário passou, o próximo avisa. */
  repeats?: boolean
}

/** Abaixo do campo: o que falta para o lembrete chegar neste aparelho. Tudo certo, não mostra nada. */
export function ReminderNotice({ when, before, timeZone, now, repeats = false }: Props) {
  const { state, busy, enable } = useDevicePush()
  const late = repeats ? 0 : before.filter((minutes) => reminderAt(when, minutes, timeZone) <= now).length
  const past = late === before.length

  let text: string | null = null
  if (past)
    text =
      late === 1
        ? 'Esse horário já passou: não haverá aviso.'
        : 'Os dois horários já passaram: não haverá aviso.'
  else if (state === 'off') text = 'Os avisos estão desligados neste aparelho.'
  else if (state === 'blocked')
    text = 'Os avisos estão bloqueados. Libere as notificações do app nas configurações do aparelho.'
  else if (state === 'install')
    text = 'No iPhone e no iPad, instale o app na tela de início para receber avisos.'
  else if (state === 'unsupported') text = 'Este navegador não recebe avisos. Ligue em outro aparelho.'
  else if (late > 0) text = 'Um dos horários já passou: só o outro vai avisar.'

  return (
    <div role="status" className="flex flex-col items-start gap-2 empty:hidden">
      {text ? <p className="m-0 text-caption text-fg-2">{text}</p> : null}
      {!past && state === 'off' ? (
        <Button type="button" variant="glass" size="sm" disabled={busy} onClick={() => void enable()}>
          {busy ? 'Ligando…' : 'Ligar avisos'}
        </Button>
      ) : null}
    </div>
  )
}
