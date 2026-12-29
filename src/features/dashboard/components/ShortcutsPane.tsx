import { Keycap, type LibraryOverview } from '@/features/library'

import { Block } from './parts'

/** Os sites de todo dia, a um toque. */
export function ShortcutsPane({ library }: { library: LibraryOverview }) {
  const { shortcuts, spaces } = library
  return (
    <Block title="Atalhos" link={{ to: '/biblioteca', label: 'Arrumar' }}>
      <ul className="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(68px,1fr))] gap-x-1 gap-y-2 p-0">
        {shortcuts.map((link) => (
          <li key={link.id} className="flex">
            <a
              href={link.url}
              target="_blank"
              rel="noopener noreferrer"
              className="group flex w-full flex-col items-center gap-1.5 rounded-card p-1 text-center text-[12.5px] leading-tight text-fg-2 no-underline hover:text-fg-1 focus-visible:shadow-focus"
            >
              <Keycap
                title={link.title}
                css={spaces.get(link.workspace_id)?.css}
                size="size-[56px] rounded-[17px]! text-[19px]"
              />
              <span className="line-clamp-2 max-w-full wrap-anywhere">{link.title}</span>
            </a>
          </li>
        ))}
      </ul>
    </Block>
  )
}
