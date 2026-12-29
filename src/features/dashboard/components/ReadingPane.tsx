import { Button, ButtonLink, IconExternal } from '@/components/ui'
import {
  Cover,
  domainOf,
  type LibraryOverview,
  LinkField,
  MEDIA,
  mediumIn,
  suggestionFrom,
  useLibraryActions,
  waitingDays,
} from '@/features/library'
import { agoText } from '@/lib/dates'

import { Block, BlockError } from './parts'

/** A sugestão do dia, a mesma da Biblioteca: abrir, marcar como lido ou salvar outro. */
export function ReadingPane({ library }: { library: LibraryOverview }) {
  const { read } = useLibraryActions()
  const { pile, suggestions, spaces, home, today, timeZone } = library
  const link = suggestionFrom(suggestions)
  return (
    <Block
      title="Para ler"
      note={pile.length > 1 ? `mais ${pile.length - 1} na banca` : undefined}
      link={{ to: '/biblioteca', label: 'Ver a banca' }}
    >
      {library.isError ? (
        <BlockError what="os links" onRetry={library.refetch} />
      ) : (
        <>
          {link ? (
            <div className="flex items-center gap-[18px] py-1">
              <Cover
                link={link}
                space={spaces.get(link.workspace_id)}
                size="small"
                hidden
                className="shrink-0"
              />
              <div className="flex min-w-0 flex-1 flex-col gap-1 text-[13px] text-fg-2">
                <p className="m-0">Sugestão de hoje</p>
                <h3 className="m-0 line-clamp-3 font-display text-[17px] leading-[1.22] font-semibold tracking-[-0.02em] wrap-anywhere text-fg-1">
                  {link.title}
                </h3>
                <p className="m-0 truncate">
                  {domainOf(link.url)}, {agoText(waitingDays(link, today, timeZone))}
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <ButtonLink size="sm" href={link.url}>
                    Abrir
                    <IconExternal size={15} />
                    <span className="sr-only">em outra aba: {link.title}</span>
                  </ButtonLink>
                  <Button size="sm" variant="glass" onClick={() => read(link)}>
                    {MEDIA[mediumIn(link)].act}
                    <span className="sr-only">: {link.title}</span>
                  </Button>
                </div>
              </div>
            </div>
          ) : null}
          <LinkField small home={home} className="mt-auto" />
        </>
      )}
    </Block>
  )
}
