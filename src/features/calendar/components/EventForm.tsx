import { Popover } from '@/components/ui'

import { EventCard, type EventCardProps } from './EventCard'

/** O cartão do evento fora do Calendário (ex.: um bloco de estudo), já com todas as opções. */
export function EventForm({ onClose, ...props }: Pick<EventCardProps, 'initial'> & { onClose: () => void }) {
  return (
    <Popover open onClose={onClose} title="Novo evento" quiet>
      <EventCard full {...props} onClose={() => onClose()} />
    </Popover>
  )
}
