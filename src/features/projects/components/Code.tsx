import { useState } from 'react'

import { Button, ButtonLink, ErrorState, quietButton, Skeleton } from '@/components/ui'
import { type Task } from '@/features/tasks'
import { cn } from '@/lib/cn'
import { useOnline } from '@/lib/sync/useOnline'

import {
  type Band,
  bandsOf,
  bandTitle,
  type Commit,
  liveOf,
  readWords,
  type Repo,
  repoUrl,
  sayCode,
} from '../code'
import { useFreshRepo, useGitHub, useRepo } from '../github'
import { type Clock } from '../overview'
import { type Project } from '../types'
import { BlankTape, CodeTape, Sign } from './CodeTape'
import { DeskHead, Table } from './desk'
import { LinkRepo } from './LinkRepo'
import { Pulls } from './Pulls'

/** O repositório do projeto: o que está no ar, o que espera para entrar e o que mudou por último. */
export function Code({ project, tasks, clock }: { project: Project; tasks: Task[]; clock: Clock }) {
  const { repo, loaded, isError, refetch } = useRepo(project.id, true)
  const fresh = useFreshRepo(project.id, repo !== undefined && !repo.lost_at)
  if (!loaded)
    return isError ? (
      <Trouble
        title="Não deu para carregar o código"
        description="Confira a conexão e tente de novo."
        onRetry={() => void refetch()}
      />
    ) : (
      <Waiting label="Carregando o código" />
    )
  if (!repo) return <LinkRepo project={project} clock={clock} />
  if (repo.lost_at) return <Lost repo={repo} />
  if (!repo.read_at)
    return fresh.isFetching ? (
      <Waiting label="Lendo o repositório" />
    ) : (
      <Trouble
        title="Não deu para ler o repositório"
        description="O GitHub não respondeu desta vez. Nada se perdeu."
        onRetry={() => void fresh.refetch()}
      />
    )
  return <Desk repo={repo} readAt={repo.read_at} tasks={tasks} clock={clock} />
}

/** Quando o app leu, e o caminho para o repositório. Vai ao lado das abas. */
export function RepoStamp({ repo, clock }: { repo: Repo; clock: Clock }) {
  const online = useOnline()
  return (
    <p className="m-0 ml-auto flex items-center gap-1.5 text-[13px] text-fg-3 max-md:hidden">
      {repo.read_at ? (
        <span className={cn('tabular', online && 'max-[73.75rem]:hidden')}>
          {readWords(repo.read_at, clock, online)} ·
        </span>
      ) : null}
      <a href={repoUrl(repo)} target="_blank" rel="noopener noreferrer" className={cn(quietButton, 'gap-1')}>
        <span className="max-[73.75rem]:hidden">{repo.full_name}</span>
        <span className="min-[73.75rem]:hidden">GitHub</span>
        <span aria-hidden="true">↗</span>
      </a>
    </p>
  )
}

function Desk({ repo, readAt, tasks, clock }: { repo: Repo; readAt: string; tasks: Task[]; clock: Clock }) {
  const online = useOnline()
  const [key, setKey] = useState<string | null>(null)
  const bands = bandsOf(repo, clock)
  const picked = bands.find((one) => one.key === key) ?? bands.at(-1)
  const { title, note, lit, plaque, action } = sayCode(repo, clock)
  const signed = lit !== null
  return (
    <>
      <Table plain={!signed}>
        <DeskHead
          title={title}
          note={
            <>
              {note}
              {online ? null : <span className="block md:hidden">{readWords(readAt, clock, online)}.</span>}
            </>
          }
        >
          {action ? (
            <ButtonLink href={action.url} variant="glass" className="max-md:w-full">
              {action.label}
              <span aria-hidden="true">↗</span>
            </ButtonLink>
          ) : null}
        </DeskHead>
        {bands.length ? (
          <CodeTape bands={bands} picked={picked} clock={clock} onPick={setKey} />
        ) : signed ? (
          <BlankTape />
        ) : null}
        {signed ? (
          <Sign
            lit={lit}
            wired={bands.some((one) => one.state === 'live')}
            version={liveOf(repo)?.id}
            plaque={plaque}
          />
        ) : null}
      </Table>
      <div
        className={cn(
          'grid grid-cols-[minmax(0,1fr)] border-t border-divider',
          picked && 'min-[73.75rem]:grid-cols-[minmax(0,1fr)_384px]',
        )}
      >
        <Pulls repo={repo} tasks={tasks} clock={clock} />
        {picked ? <Commits band={picked} before={bands[bands.indexOf(picked) - 1]} clock={clock} /> : null}
      </div>
    </>
  )
}

/** O que veio na faixa escolhida. Se foi pouco, a de antes aparece embaixo. */
function Commits({ band, before, clock }: { band: Band; before: Band | undefined; clock: Clock }) {
  const { title, side, late } = bandTitle(band, clock)
  const older = before && band.commits.length < 5 ? before : undefined
  return (
    <section
      aria-label="Commits da faixa escolhida"
      className="flex min-w-0 flex-col gap-4 border-t border-divider p-[18px] md:px-7 md:pt-[22px] md:pb-6 min-[73.75rem]:border-t-0 min-[73.75rem]:border-l min-[73.75rem]:px-6"
    >
      <Heading title={title} side={side} late={late} />
      <CommitList key={band.key} commits={band.commits} />
      {older ? (
        <>
          <div className="border-t border-divider pt-3.5">
            <Heading
              {...bandTitle(older, clock)}
              {...(older.state === 'live' ? { side: 'no ar' } : {})}
              quiet
            />
          </div>
          <CommitList key={older.key} commits={older.commits} quiet />
        </>
      ) : null}
      <a
        href={band.url}
        target="_blank"
        rel="noopener noreferrer"
        className={cn(quietButton, '-mx-2 -mt-2.5 -mb-2 gap-1 self-start')}
      >
        {late ? 'Ver o erro' : 'Ver no GitHub'}
        <span aria-hidden="true">↗</span>
      </a>
    </section>
  )
}

const Heading = ({
  title,
  side,
  late,
  quiet = false,
}: {
  title: string
  side: string
  late: boolean
  quiet?: boolean
}) => (
  <div className="flex flex-wrap items-baseline gap-x-2">
    <h3
      className={cn(
        'm-0 font-display font-semibold tabular',
        quiet ? 'text-[14.5px] tracking-[-0.01em] text-fg-2' : 'text-[18px] tracking-[-0.02em]',
      )}
    >
      {title}
    </h3>
    <span className={cn('text-[13px] tabular', late ? 'font-semibold text-danger-soft' : 'text-fg-3')}>
      {side}
    </span>
  </div>
)

/** Uma publicação pode levar dezenas: o resto abre no toque. */
const FIRST = 8

function CommitList({ commits, quiet = false }: { commits: Commit[]; quiet?: boolean }) {
  const [all, setAll] = useState(false)
  const shown = all ? commits : commits.slice(0, FIRST)
  const more = commits.length - shown.length
  return (
    <div className="-mt-1 flex flex-col items-start">
      <ul className={cn('m-0 w-full list-none p-0', quiet ? 'text-fg-2' : 'text-fg-1')}>
        {shown.map(({ sha, title, add, del }) => (
          <li
            key={sha}
            className="flex gap-3.5 border-t border-divider py-[11px] text-[14px] leading-[1.4] first:border-t-0 first:pt-0.5"
          >
            <span className="min-w-0 flex-1 wrap-anywhere">{title}</span>{' '}
            <span className="shrink-0 text-[12.5px] leading-[1.6] whitespace-nowrap text-fg-3 tabular">
              <span className="sr-only">linhas: </span>+{add}
              {del ? ` −${del}` : ''}
            </span>
          </li>
        ))}
      </ul>
      {more > 0 ? (
        <button type="button" onClick={() => setAll(true)} className={cn(quietButton, '-mx-2 text-fg-2!')}>
          e mais {more}
          <span className="sr-only"> commits</span>
        </button>
      ) : null}
    </div>
  )
}

/** A mesa com a placa apagada: só acende com a resposta. */
const Waiting = ({ label }: { label: string }) => (
  <div role="group" aria-label={label} aria-busy="true">
    <Table>
      <div className="col-span-full mb-[18px] flex flex-col gap-2.5 md:mb-[22px]">
        <Skeleton className="h-7 w-64 max-w-full" />
        <Skeleton className="h-4 w-80 max-w-full" />
      </div>
      <BlankTape />
      <Sign lit={false} />
    </Table>
  </div>
)

const Trouble = (props: { title: string; description: string; onRetry: () => void }) => (
  <div className="border-t border-divider px-5 py-10">
    <ErrorState {...props} />
  </div>
)

/** A permissão saiu no GitHub, ou o repositório foi apagado. */
function Lost({ repo }: { repo: Repo }) {
  const { connect, unlink } = useGitHub()
  return (
    <Table>
      <DeskHead
        title="O app perdeu o acesso a este repositório"
        note={`Acontece quando ${repo.full_name} sai da lista que você liberou no GitHub. O resto do projeto continua igual.`}
      >
        <div className="flex flex-wrap gap-2">
          <Button
            disabled={connect.isPending || connect.isSuccess}
            onClick={() => connect.mutate(`/projetos/${repo.project_id}?ver=codigo`)}
          >
            Ligar de novo
          </Button>
          <Button variant="glass" disabled={unlink.isPending} onClick={() => unlink.mutate(repo)}>
            Tirar do projeto
          </Button>
        </div>
      </DeskHead>
      <BlankTape />
      <Sign lit={false} />
    </Table>
  )
}
