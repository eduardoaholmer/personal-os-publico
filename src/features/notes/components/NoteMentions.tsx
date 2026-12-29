import { Link } from 'react-router'

import { useMentionsOf } from '../hooks'
import { type LinkType } from '../types'

/** "Mencionada em": anotações que citam a tarefa, o projeto ou o curso. */
export function NoteMentions({ type, id }: { type: LinkType; id: string }) {
  const mentions = useMentionsOf(type, id)
  return (
    <section aria-label="Mencionada em" className="flex flex-col gap-2 border-t border-divider pt-4">
      <h3 className="font-display text-[15px] font-semibold">Mencionada em</h3>
      {mentions.length ? (
        <ul className="m-0 flex list-none flex-col gap-1 p-0">
          {mentions.map((m) => (
            <li key={m.id}>
              <Link
                to={`/anotacoes/${m.id}`}
                className="inline-flex min-h-11 items-center gap-2 rounded-item px-2 text-ui text-fg-1 no-underline hover:bg-hover"
              >
                <span className="text-caption text-fg-3">Nota</span>
                {m.title}
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="m-0 text-caption text-fg-3">
          Nenhuma anotação cita{' '}
          {type === 'task' ? 'esta tarefa' : type === 'course' ? 'este curso' : 'este projeto'} ainda.
        </p>
      )}
    </section>
  )
}
