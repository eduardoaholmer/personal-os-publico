import { reminderOptions, type ReminderPair } from '../options'

type Props = {
  reminders: ReminderPair
  slot: 1 | 2
  /** Item com hora; sem hora, o aviso conta a partir das 9h. */
  timed: boolean
}

/** As opções de um dos dois lembretes, sem a que o outro já usa. */
export function ReminderOptions({ reminders, slot, timed }: Props) {
  const [own, other] =
    slot === 1
      ? [reminders.remind_before, reminders.remind_before_2]
      : [reminders.remind_before_2, reminders.remind_before]
  return (
    <>
      <option value="">{slot === 1 ? 'Sem lembrete' : 'Sem segundo lembrete'}</option>
      {reminderOptions(timed, own)
        .filter((option) => option.value !== other)
        .map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
    </>
  )
}
