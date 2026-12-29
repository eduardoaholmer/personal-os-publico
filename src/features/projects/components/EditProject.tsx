import { useId, useState } from 'react'

import { Button, fieldClass, FormSheet, IconArchive } from '@/components/ui'
import { cn } from '@/lib/cn'

import { type ProjectPatch } from '../api'
import { useGitHub, useRepo } from '../github'
import { type Project } from '../types'

type Props = {
  project: Project
  workspaces: { id: string; name: string }[]
  onSave: (patch: ProjectPatch) => void
  onArchive: () => void
  /** Abre a aba Código, onde se escolhe o repositório. */
  onLinkRepo: () => void
  onClose: () => void
}

const label = 'text-[13px] font-medium text-fg-2'
const area = cn(fieldClass, 'min-h-[88px] resize-y py-3 leading-relaxed')

/** O que não muda todo dia: nome, espaço, descrição, limite, repositório e arquivar. */
export function EditProject({ project, workspaces, onSave, onArchive, onLinkRepo, onClose }: Props) {
  const id = useId()
  const { repo, loaded } = useRepo(project.id)
  const { unlink } = useGitHub()
  const [name, setName] = useState(project.name)
  const [space, setSpace] = useState(project.workspace_id)
  const [description, setDescription] = useState(project.description)
  const [limit, setLimit] = useState(project.wip_limit ? String(project.wip_limit) : '')
  const [stack, setStack] = useState(project.stack.join(', '))
  const [missing, setMissing] = useState(false)

  function submit() {
    if (!name.trim()) {
      setMissing(true)
      document.getElementById(`${id}-nome`)?.focus()
      return
    }
    const most = Math.round(Number(limit))
    onSave({
      name: name.trim(),
      workspace_id: space,
      description: description.trim(),
      wip_limit: limit && most >= 1 && most <= 99 ? most : null,
      stack: stack
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 20),
    })
  }

  return (
    <FormSheet title="Editar projeto" submit="Salvar" onSubmit={submit} onClose={onClose}>
      <div className="flex flex-col gap-1.5">
        <label htmlFor={`${id}-nome`} className={label}>
          Nome
        </label>
        <input
          id={`${id}-nome`}
          value={name}
          maxLength={120}
          aria-invalid={missing || undefined}
          aria-describedby={missing ? `${id}-erro` : undefined}
          onChange={(e) => {
            setName(e.target.value)
            setMissing(false)
          }}
          className={fieldClass}
        />
        {missing ? (
          <p id={`${id}-erro`} className="m-0 text-caption font-medium text-danger-fg">
            ! Dê um nome ao projeto
          </p>
        ) : null}
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor={`${id}-descricao`} className={label}>
          Descrição
        </label>
        <textarea
          id={`${id}-descricao`}
          value={description}
          maxLength={2000}
          onChange={(e) => setDescription(e.target.value)}
          className={area}
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${id}-espaco`} className={label}>
            Espaço
          </label>
          <select
            id={`${id}-espaco`}
            value={space}
            onChange={(e) => setSpace(e.target.value)}
            className={cn(fieldClass, '[&>option]:bg-surface-solid')}
          >
            {workspaces.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${id}-limite`} className={label}>
            Limite em andamento
          </label>
          <input
            id={`${id}-limite`}
            type="number"
            min={1}
            max={99}
            inputMode="numeric"
            value={limit}
            onChange={(e) => setLimit(e.target.value)}
            placeholder="Sem limite"
            className={fieldClass}
          />
        </div>
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor={`${id}-stack`} className={label}>
          Tecnologias
        </label>
        <input
          id={`${id}-stack`}
          value={stack}
          onChange={(e) => setStack(e.target.value)}
          placeholder="Separe por vírgula"
          className={fieldClass}
        />
      </div>
      {loaded ? (
        <div className="flex flex-col items-start gap-1 border-t border-divider pt-3">
          <p className={cn(label, 'm-0')}>Repositório do GitHub</p>
          {repo ? (
            <div className="flex w-full items-center gap-3">
              <span className="min-w-0 flex-1 text-[15px] wrap-anywhere">{repo.full_name}</span>
              <Button
                variant="text"
                className="-mr-3.5"
                disabled={unlink.isPending}
                onClick={() => unlink.mutate(repo)}
              >
                Desligar
              </Button>
            </div>
          ) : (
            <>
              <Button variant="text" className="-ml-3.5" onClick={onLinkRepo}>
                Ligar um repositório
              </Button>
              <p className="m-0 text-[13px] text-fg-3">
                Mostra as publicações, os PRs e os commits na aba Código.
              </p>
            </>
          )}
        </div>
      ) : null}
      {project.archived_at ? null : (
        <div className="flex flex-col items-start gap-1 border-t border-divider pt-3">
          <Button variant="text" className="-ml-3.5" onClick={onArchive}>
            <IconArchive size={16} />
            Arquivar projeto
          </Button>
          <p className="m-0 text-[13px] text-fg-3">Sai da lista e das opções. Nada é apagado.</p>
        </div>
      )}
    </FormSheet>
  )
}
