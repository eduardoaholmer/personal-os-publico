import { Link } from 'react-router'

import { Button, ErrorState, quietButton, SettingsPane, Skeleton } from '@/components/ui'
import { cn } from '@/lib/cn'

import { useGitHub, useGitHubReturn, useGitHubStatus, useRepos } from '../github'
import { useProjects } from '../hooks'

/** A ligação com o GitHub vale para o app todo; o repositório de cada projeto se escolhe no projeto. */
export function GitHubSettings() {
  const status = useGitHubStatus()
  const repos = useRepos()
  const projects = useProjects()
  const { connect, disconnect } = useGitHub()
  const back = useGitHubReturn()
  const leaving = connect.isPending || connect.isSuccess
  const leave = () => connect.mutate('/preferencias')

  const followed = (repos.data ?? [])
    .flatMap((repo) => {
      const project = projects.data?.find((one) => one.id === repo.project_id && !one.deleted_at)
      return project ? [{ repo, project }] : []
    })
    .sort((a, b) => a.project.name.localeCompare(b.project.name, 'pt-BR'))

  return (
    <SettingsPane title="GitHub">
      {back ? (
        <p role="status" className={cn('m-0 text-[14px]', back.ok ? 'text-fg-1' : 'text-danger-fg')}>
          {back.ok ? back.text : `! ${back.text}`}
        </p>
      ) : null}
      {status.isPending ? (
        <div className="flex flex-col gap-3" role="group" aria-label="Carregando a conexão com o GitHub">
          <Skeleton className="h-5 w-64 max-w-full" />
          <Skeleton className="h-11 w-48" />
        </div>
      ) : status.isError && !status.data ? (
        <ErrorState
          title="Não deu para ver a conexão com o GitHub"
          description="Confira a conexão e tente de novo."
          onRetry={() => void status.refetch()}
        />
      ) : !status.data.connected ? (
        <>
          <p className="m-0 text-[14px] text-fg-2">
            Acompanhe dentro de cada projeto as publicações, os PRs esperando e os últimos commits. O app só
            lê: não muda nada no GitHub nem guarda os arquivos.
          </p>
          <div className="flex flex-wrap items-center gap-2.5">
            <Button onClick={leave} disabled={leaving}>
              {leaving ? 'Abrindo o GitHub…' : 'Conectar o GitHub'}
            </Button>
            {status.data.app_url ? (
              <a href={status.data.app_url} target="_blank" rel="noopener noreferrer" className={quietButton}>
                Apagar o app no GitHub<span aria-hidden="true">&nbsp;↗</span>
              </a>
            ) : null}
          </div>
        </>
      ) : (
        <>
          <p className="m-0 text-[14px] text-fg-1">✓ Conectado como {status.data.account}</p>
          {followed.length ? (
            <ul aria-label="Repositórios acompanhados" className="m-0 flex list-none flex-col p-0">
              {followed.map(({ repo, project }) => (
                <li key={repo.id} className="border-t border-divider first:border-0">
                  <Link
                    to={`/projetos/${project.id}?ver=codigo`}
                    className="flex min-h-12 flex-wrap items-center gap-x-3 rounded-item py-1.5 text-[14px] font-medium text-fg-1 no-underline hover:text-link focus-visible:shadow-focus"
                  >
                    <span className="min-w-0 flex-1 wrap-anywhere">{project.name}</span>{' '}
                    <span
                      className={cn(
                        'text-[13px] font-normal wrap-anywhere',
                        repo.lost_at ? 'text-danger-soft' : 'text-fg-3',
                      )}
                    >
                      {repo.lost_at ? '! sem acesso' : repo.full_name}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : repos.data && projects.data ? (
            <p className="m-0 text-[14px] text-fg-2">
              Nenhum projeto tem repositório ainda. Abra um projeto, toque em Editar e ligue um.
            </p>
          ) : null}
          <div className="flex flex-wrap gap-2.5">
            <Button variant="outline" onClick={leave} disabled={leaving}>
              Escolher repositórios
            </Button>
            <Button variant="outline" onClick={() => disconnect.mutate()} disabled={disconnect.isPending}>
              Desconectar
            </Button>
          </div>
        </>
      )}
    </SettingsPane>
  )
}
