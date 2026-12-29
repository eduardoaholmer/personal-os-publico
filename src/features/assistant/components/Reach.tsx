import { type ReactNode } from 'react'

const CAN = [
  'Ler tarefas, agenda, projetos, notas, hábitos, treinos, alimentação, estudos, ideias e links',
  'Criar e mudar tarefas, eventos, notas, ideias e links, marcar hábitos e anotar compras',
]
const CANNOT = ['Ver Finanças ou os arquivos dos projetos', 'Apagar qualquer coisa']

type Level = 'h2' | 'h3'
type GroupProps = { title: string; as: Level; sign: ReactNode; children: string[] }

function Group({ title, as: Title, sign, children }: GroupProps) {
  return (
    <div>
      <Title className="m-0 text-[14px] font-semibold text-fg-1">{title}</Title>
      <ul className="m-0 mt-1.5 flex list-none flex-col gap-1.5 p-0">
        {children.map((line) => (
          <li key={line} className="flex gap-2 text-[14px] text-fg-2">
            <span aria-hidden="true" className="w-4 shrink-0 text-center text-fg-1">
              {sign}
            </span>
            {line}
          </li>
        ))}
      </ul>
    </div>
  )
}

/** O que o Claude alcança, dito igual ao autorizar e em Preferências. Quem garante são as políticas do banco. */
export function Reach({ as }: { as: Level }) {
  return (
    <div className="flex flex-col gap-4">
      <Group as={as} title="Ele pode" sign="✓">
        {CAN}
      </Group>
      <Group as={as} title="Ele não pode" sign="×">
        {CANNOT}
      </Group>
    </div>
  )
}
