import { Link } from 'react-router'

import { bornText, IdeaField, type IdeaOverview, Photo, stageText, useIdeaActions } from '@/features/ideas'

import { Block, BlockError } from './parts'

const SHOWN = 3

/** As últimas ideias, com a etapa de cada uma, e o campo para a próxima. */
export function IdeasPane({ ideas }: { ideas: IdeaOverview }) {
  const { add } = useIdeaActions()
  const { home, spaces } = ideas
  return (
    <Block
      title="Ideias recentes"
      note={ideas.stuck.length ? `${ideas.stuck.length} para decidir` : undefined}
      link={{ to: '/ideias', label: 'Ver o varal' }}
    >
      {ideas.isError ? (
        <BlockError what="as ideias" onRetry={ideas.refetch} />
      ) : (
        <>
          <ul className="m-0 flex list-none flex-col p-0">
            {ideas.open.slice(0, SHOWN).map((idea) => (
              <li key={idea.id} className="border-t border-divider first:border-t-0">
                <Link
                  to={`/ideias?ideia=${idea.id}`}
                  className="flex min-h-[58px] items-center gap-3 rounded-item py-2 text-fg-1 no-underline hover:bg-hover focus-visible:shadow-focus"
                >
                  <Photo
                    idea={idea}
                    space={spaces.get(idea.workspace_id)}
                    faded={ideas.stuck.includes(idea)}
                    className="h-10 w-[50px] shrink-0 rounded-[4px] bg-photo-blank"
                  />
                  <span className="flex min-w-0 flex-col gap-0.5">
                    <span className="truncate text-[14.5px] font-semibold">{idea.title}</span>
                    <span className="truncate text-[13px] text-fg-3">
                      {stageText(idea)}, {bornText(idea, ideas)}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          <IdeaField
            small
            home={home?.name}
            className="mt-auto"
            onAdd={(title) => {
              if (home) add(title, home.id)
            }}
          />
        </>
      )}
    </Block>
  )
}
