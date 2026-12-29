import { useState } from 'react'

import {
  Button,
  ErrorState,
  IconBook,
  IconClose,
  IconEye,
  Input,
  quietButton,
  Skeleton,
} from '@/components/ui'
import { cn } from '@/lib/cn'
import { agoText, daysBetween, localDateKey } from '@/lib/dates'
import { useOnline } from '@/lib/sync/useOnline'

import { repoInLink } from '../code'
import { type Reachable, useGitHub, useGitHubReturn, useGitHubStatus, useReachable } from '../github'
import { type Clock } from '../overview'
import { linksOf, type Project } from '../types'
import { BlankTape, Sign } from './CodeTape'
import { DeskHead, Table } from './desk'

const READS = [
  'Os commits: título, hora e quantas linhas mudaram',
  'Os PRs abertos e o resultado dos testes',
  'Cada publicação, e se ela deu certo',
]
const NEVER = [
  'Não muda nada no GitHub: a permissão é só de leitura',
  'Não abre nem guarda os arquivos do código, embora o GitHub exija liberar a leitura deles',
  'Não vê os repositórios que você não escolher',
]

/** Ligar o projeto a um repositório: primeiro o GitHub, uma vez só; depois, qual é o deste projeto. */
export function LinkRepo({ project, clock }: { project: Project; clock: Clock }) {
  const status = useGitHubStatus()
  const { connect } = useGitHub()
  const back = useGitHubReturn()
  const online = useOnline()
  const leave = () => connect.mutate(`/projetos/${project.id}?ver=codigo`)
  // Depois do toque a página está saindo para o GitHub: o botão não volta a valer.
  const leaving = connect.isPending || connect.isSuccess

  if (status.data?.connected)
    return <Choose project={project} clock={clock} onMore={leave} leaving={leaving} />

  return (
    <>
      <Table>
        <DeskHead
          title="Veja daqui o que está no ar"
          note={
            online
              ? 'Ligue o GitHub para acompanhar as publicações, os PRs esperando e os últimos commits deste projeto.'
              : 'Ligar o GitHub precisa de internet. O resto do projeto funciona igual.'
          }
        >
          <Button className="max-md:w-full" onClick={leave} disabled={!online || leaving || status.isPending}>
            {leaving ? 'Abrindo o GitHub…' : 'Conectar o GitHub'}
          </Button>
        </DeskHead>
        <BlankTape />
        <Sign lit={false} />
      </Table>
      {back && !back.ok ? (
        <p
          role="alert"
          className="m-0 border-t border-divider px-[18px] py-3.5 text-[14px] font-medium text-danger-soft md:px-7"
        >
          ! {back.text}
        </p>
      ) : null}
      <div className="grid grid-cols-[minmax(0,1fr)] border-t border-divider md:grid-cols-2">
        <Promise title="O que o app lê" items={READS} />
        <Promise title="O que ele não faz" items={NEVER} never />
      </div>
      <p className="m-0 border-t border-divider px-[18px] py-4 text-[13.5px] text-fg-2 md:px-7">
        O GitHub pede duas confirmações: criar o app, que fica só na sua conta, e escolher os repositórios que
        ele alcança. Repositórios de uma organização ficam de fora.
      </p>
    </>
  )
}

function Promise({ title, items, never = false }: { title: string; items: string[]; never?: boolean }) {
  const Icon = never ? IconClose : IconEye
  return (
    <section
      className={cn(
        'flex flex-col gap-3 p-[18px] md:px-7 md:pt-[22px] md:pb-[26px]',
        never && 'border-t border-divider md:border-t-0 md:border-l',
      )}
    >
      <h3 className="m-0 font-display text-widget">{title}</h3>
      <ul className="m-0 flex list-none flex-col p-0">
        {items.map((item) => (
          <li key={item} className="flex gap-3 py-[5px] text-[14.5px] leading-normal text-fg-2">
            <Icon
              size={18}
              strokeWidth={never ? 2 : undefined}
              className={cn('mt-0.5 shrink-0', never ? 'text-fg-3' : 'text-blue-soft')}
            />
            {item}
          </li>
        ))}
      </ul>
    </section>
  )
}

/** Mais que isto, a lista ganha um campo para filtrar. */
const FEW = 8

function Choose({
  project,
  clock,
  onMore,
  leaving,
}: {
  project: Project
  clock: Clock
  onMore: () => void
  leaving: boolean
}) {
  const reach = useReachable(true)
  const { link } = useGitHub()
  const [text, setText] = useState('')
  const known = new Set(
    linksOf(project).flatMap(({ url }) => repoInLink(url)?.toLocaleLowerCase('pt-BR') ?? []),
  )
  const isKnown = ({ name }: Reachable) => known.has(name.toLocaleLowerCase('pt-BR'))
  const all = [...(reach.data ?? [])].sort((a, b) => Number(isKnown(b)) - Number(isKnown(a)))
  const wanted = text.trim().toLocaleLowerCase('pt-BR')
  const found = all.filter(({ name }) => name.toLocaleLowerCase('pt-BR').includes(wanted))
  const shown = found.slice(0, wanted ? 30 : FEW)

  return (
    <>
      <Table>
        <DeskHead
          title="Qual é o repositório deste projeto?"
          note="O GitHub está ligado. Escolha um, e a placa acende."
        />
        <BlankTape />
        <Sign lit={false} />
      </Table>
      <div className="flex flex-col gap-3.5 border-t border-divider px-[18px] pt-5 pb-[26px] md:px-7">
        {reach.isPending ? (
          <div role="group" aria-label="Carregando os repositórios" aria-busy="true" className="grid gap-3">
            <Skeleton className="h-[62px] w-full rounded-card" />
            <Skeleton className="h-[62px] w-full rounded-card" />
          </div>
        ) : reach.isError ? (
          <ErrorState
            title="Não deu para ver os seus repositórios"
            description="Confira a conexão e tente de novo."
            onRetry={() => void reach.refetch()}
          />
        ) : all.length === 0 ? (
          <p className="m-0 text-[14.5px] text-fg-2">Nenhum repositório liberado para o app ainda.</p>
        ) : (
          <>
            {all.length > FEW ? (
              <Input
                label="Procurar"
                value={text}
                onChange={(event) => setText(event.target.value)}
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                placeholder="Nome do repositório"
              />
            ) : null}
            <ul aria-label="Repositórios que o app alcança" className="m-0 flex list-none flex-col p-0">
              {shown.map((repo, i) => (
                <li key={repo.id}>
                  <button
                    type="button"
                    disabled={link.isPending || link.isSuccess}
                    onClick={() => link.mutate({ projectId: project.id, repo })}
                    className={cn(
                      'flex min-h-[62px] w-full cursor-pointer items-center gap-3.5 border-0 px-2.5 py-2 text-left text-fg-1 focus-visible:shadow-focus disabled:cursor-default',
                      isKnown(repo)
                        ? 'rounded-card bg-code-tint inset-ring inset-ring-code-tint-line hover:bg-code-seam'
                        : 'bg-transparent hover:bg-hover',
                      i > 0 && !isKnown(repo) && 'border-t border-divider',
                    )}
                  >
                    <IconBook size={20} className="shrink-0 text-fg-2" />
                    <span className="min-w-0">
                      <b className="block text-[15px] font-semibold wrap-anywhere">{repo.name}</b>
                      <small className="text-[13px] text-fg-3">
                        {isKnown(repo)
                          ? 'É o link que já está neste projeto'
                          : repo.private
                            ? 'Privado'
                            : 'Público'}
                      </small>
                    </span>{' '}
                    <span className="ml-auto shrink-0 text-[13px] text-fg-2 tabular">
                      {link.isPending && link.variables.repo.id === repo.id ? (
                        <span role="status">Ligando…</span>
                      ) : (
                        <span className="max-md:hidden">{movedText(repo, clock)}</span>
                      )}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            {wanted && !found.length ? (
              <p className="m-0 text-[14.5px] text-fg-2">Nenhum repositório com esse nome.</p>
            ) : !wanted && all.length > FEW ? (
              <p className="m-0 text-[13px] text-fg-3">
                Estes são os {FEW} mais recentes, de {all.length}.
              </p>
            ) : null}
          </>
        )}
        <button
          type="button"
          disabled={leaving}
          onClick={onMore}
          className={cn(quietButton, '-mx-2 h-auto gap-1 self-start py-2 text-left whitespace-normal')}
        >
          {all.length ? 'Não está aqui? Liberar outro no GitHub' : 'Liberar um no GitHub'}
          <span aria-hidden="true">↗</span>
        </button>
      </div>
    </>
  )
}

const movedText = ({ moved_at }: Reachable, { today, timeZone }: Clock) =>
  moved_at ? `mudou ${agoText(daysBetween(localDateKey(new Date(moved_at), timeZone), today))}` : ''
