import { useQueryClient } from '@tanstack/react-query'
import { type FormEvent, type ReactNode, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'

import { PageHeader } from '@/components/layout'
import { MODULES } from '@/components/modules'
import {
  Button,
  ErrorState,
  IconChevronLeft,
  IconDownload,
  Input,
  Led,
  Pane,
  Segmented,
  Skeleton,
  toast,
} from '@/components/ui'
import { useAuth } from '@/features/auth'
import { useTimeZone } from '@/features/profile'
import { cn } from '@/lib/cn'
import { dayAndMonth, localDateKey } from '@/lib/dates'
import { useOnline } from '@/lib/sync/useOnline'
import { useOutbox } from '@/lib/sync/useSyncStatus'

import { type Keep, type Plan } from '../compare'
import { BadCopy, bringBack, compareWithApp, needsPassword, openCopy, type OpenCopy } from '../restore'
import { WrongPassword } from '../secret'
import { type ModuleSummary, summarize } from '../summary'
import { Mosaic } from './Mosaic'
import { Note } from './Note'

type Compared = { copy: OpenCopy; plan: Plan; lost: number; modules: ModuleSummary[] }
type Step =
  | { at: 'pick'; problem?: string }
  | { at: 'reading' }
  | { at: 'locked'; file: File; problem?: string; busy?: boolean }
  | { at: 'offline'; copy: OpenCopy }
  | { at: 'compared' | 'writing' | 'stopped' | 'done'; found: Compared }

const plural = (n: number, one: string, many: string) =>
  `${n.toLocaleString('pt-BR')} ${n === 1 ? one : many}`

/** Trazer de volta o que está numa cópia: primeiro mostra, depois grava, e nunca apaga nada. */
export function RestorePage() {
  const navigate = useNavigate()
  const [step, setStep] = useState<Step>({ at: 'pick' })
  const back = () => void navigate('/preferencias#copia')

  async function compareCopy(copy: OpenCopy) {
    setStep({ at: 'reading' })
    try {
      const { plan, lost } = await compareWithApp(copy)
      setStep({ at: 'compared', found: { copy, plan, lost, modules: summarize(plan) } })
    } catch {
      setStep({ at: 'offline', copy })
    }
  }

  async function open(file: File, password?: string) {
    setStep(password === undefined ? { at: 'reading' } : { at: 'locked', file, busy: true })
    try {
      if (password === undefined && (await needsPassword(file))) return setStep({ at: 'locked', file })
      await compareCopy(await openCopy(file, password))
    } catch (error) {
      if (error instanceof WrongPassword)
        return setStep({ at: 'locked', file, problem: 'A senha não abre este arquivo' })
      setStep({
        at: 'pick',
        problem: error instanceof BadCopy ? error.message : 'Não deu para ler este arquivo.',
      })
    }
  }

  return (
    <>
      <div className="flex flex-col">
        <button
          type="button"
          onClick={back}
          className="rounded-field -ml-1.5 inline-flex min-h-11 items-center gap-1.5 self-start px-2 text-[14px] text-fg-2 hover:text-fg-1"
        >
          <IconChevronLeft size={16} />
          Preferências
        </button>
        <PageHeader title="Restaurar" />
      </div>
      {step.at === 'pick' ? (
        <Pick problem={step.problem} onFile={(file) => void open(file)} />
      ) : step.at === 'locked' ? (
        <Locked
          key={step.file.name}
          file={step.file}
          problem={step.problem}
          busy={Boolean(step.busy)}
          onPassword={(password) => void open(step.file, password)}
          onOther={() => setStep({ at: 'pick' })}
        />
      ) : step.at === 'reading' ? (
        <Pane className="gap-5">
          <span role="status" className="text-[14px] text-fg-2">
            Comparando a cópia com o app…
          </span>
          <Skeleton className="h-16 w-full max-w-md" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
        </Pane>
      ) : step.at === 'offline' ? (
        <Pane className="py-12">
          <ErrorState
            title="Não deu para comparar com o app"
            description="Nada foi mudado. Confira a conexão e tente de novo."
            onRetry={() => void compareCopy(step.copy)}
          />
        </Pane>
      ) : (
        <Comparison
          at={step.at}
          found={step.found}
          onStep={(at) => setStep({ at, found: step.found })}
          onAgain={() => void compareCopy(step.found.copy)}
          onOther={() => setStep({ at: 'pick' })}
          onDone={back}
        />
      )}
    </>
  )
}

function Pick({ problem, onFile }: { problem?: string; onFile: (file: File) => void }) {
  const input = useRef<HTMLInputElement>(null)
  const [over, setOver] = useState(false)
  const take = (files: FileList | null) => {
    const file = files?.[0]
    if (file) onFile(file)
  }
  return (
    <Pane className="p-4! md:p-6!">
      <div
        onDragOver={(event) => {
          event.preventDefault()
          setOver(true)
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(event) => {
          event.preventDefault()
          setOver(false)
          take(event.dataTransfer.files)
        }}
        className={cn(
          'flex flex-col items-center gap-3.5 rounded-[20px] border-[1.5px] border-dashed border-line-strong px-5 py-11 text-center transition-colors',
          over && 'border-accent bg-hover',
        )}
      >
        <IconDownload size={30} className="text-fg-2" />
        <h2 className="m-0 font-display text-[20px] font-semibold tracking-[-0.02em]">
          Solte aqui o arquivo da cópia
        </h2>
        <p className="m-0 text-[14px] text-fg-2">Você vê o que muda antes de confirmar.</p>
        {problem ? (
          <p role="alert" className="m-0 text-[14px] text-danger-fg">
            <span aria-hidden="true">! </span>
            {problem}
          </p>
        ) : null}
        <Button onClick={() => input.current?.click()}>Escolher arquivo</Button>
        <input
          ref={input}
          type="file"
          accept=".zip,.cofre"
          aria-label="Arquivo da cópia"
          tabIndex={-1}
          className="sr-only"
          onChange={(event) => {
            take(event.target.files)
            event.target.value = ''
          }}
        />
        <p className="m-0 max-w-[46ch] text-[13px] text-fg-3">
          É o .zip que o app baixou. As Finanças ficam em outro arquivo: traga um de cada vez.
        </p>
      </div>
    </Pane>
  )
}

function Locked({
  file,
  problem,
  busy,
  onPassword,
  onOther,
}: {
  file: File
  problem?: string
  busy: boolean
  onPassword: (password: string) => void
  onOther: () => void
}) {
  const [password, setPassword] = useState('')
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (password && !busy) onPassword(password)
  }
  return (
    <Pane as="form" {...{ onSubmit: submit }} aria-label="Abrir arquivo com senha" className="gap-5 md:p-7!">
      <div>
        <h2 className="m-0 font-display text-[22px] font-semibold tracking-[-0.02em]">
          Este arquivo tem senha
        </h2>
        <p className="m-0 mt-2 text-[15px] break-words text-fg-2">
          {file.name}. É a senha que você criou ao baixar esta cópia, não a de entrar no app.
        </p>
      </div>
      <Input
        label="Senha do arquivo"
        type="password"
        autoComplete="off"
        value={password}
        onChange={(event) => setPassword(event.target.value)}
        error={problem}
        className="md:max-w-[340px]"
      />
      <div className="flex flex-wrap gap-2.5">
        <Button type="submit" disabled={!password || busy}>
          {busy ? 'Abrindo…' : 'Abrir'}
        </Button>
        <Button variant="outline" onClick={onOther} disabled={busy}>
          Escolher outro arquivo
        </Button>
      </div>
    </Pane>
  )
}

const LISTED = 12
function Names({ label, names }: { label: string; names: string[] }) {
  if (!names.length) return null
  const rest = names.length - LISTED
  return (
    <p className="m-0 break-words">
      <b className="font-semibold text-fg-1">{label}:</b> {names.slice(0, LISTED).join(', ')}
      {rest > 0 ? ` e mais ${rest.toLocaleString('pt-BR')}` : ''}
    </p>
  )
}

function Comparison({
  at,
  found,
  onStep,
  onAgain,
  onOther,
  onDone,
}: {
  at: 'compared' | 'writing' | 'stopped' | 'done'
  found: Compared
  onStep: (at: 'writing' | 'stopped' | 'done') => void
  onAgain: () => void
  onOther: () => void
  onDone: () => void
}) {
  const auth = useAuth()
  const timeZone = useTimeZone()
  const queryClient = useQueryClient()
  const online = useOnline()
  const waiting = useOutbox().items.length
  const [keep, setKeep] = useState<Keep>('app')
  const here = useRef(true)
  useEffect(() => {
    here.current = true
    return () => {
      here.current = false
    }
  }, [])
  const { copy, plan, lost, modules } = found
  const total = (key: 'missing' | 'different') => modules.reduce((sum, module) => sum + module[key].length, 0)
  const [missing, different] = [total('missing'), total('different')]
  const count = missing + (keep === 'file' ? different : 0)
  const done = at === 'done'
  const day = dayAndMonth(localDateKey(new Date(copy.data.criado_em), timeZone))

  async function bring() {
    if (auth.status !== 'signed-in') return
    onStep('writing')
    try {
      await bringBack(copy, plan, keep, auth.session.user.id)
      onStep('done')
      // Quem ficou na tela já está vendo.
      if (!here.current) toast({ message: plural(count, 'item voltou', 'itens voltaram'), tone: 'success' })
    } catch {
      onStep('stopped')
    }
    // Voltou para todas as telas, e não só para esta.
    await queryClient.invalidateQueries()
  }

  let title: ReactNode
  if (done)
    title = (
      <>
        <strong className="font-semibold">{count === 1 ? 'item voltou.' : 'itens voltaram.'}</strong> O resto
        ficou como estava
      </>
    )
  else if (missing)
    title = (
      <>
        <strong className="font-semibold">
          {missing === 1 ? 'item volta para o app.' : 'itens voltam para o app.'}
        </strong>{' '}
        O que você fez depois da cópia fica
      </>
    )
  else
    title = (
      <>
        <strong className="font-semibold">Não falta nada no app.</strong>{' '}
        {different
          ? `${plural(different, 'item está diferente', 'itens estão diferentes')} do arquivo`
          : 'Tudo o que está nesta cópia já está aqui'}
      </>
    )
  const number = done ? count : missing

  return (
    <Pane aria-label="Comparação" aria-busy={at === 'writing'} className="gap-0! p-0!">
      <div className="flex items-center gap-6 px-[18px] py-[18px] md:px-7 md:pt-[26px] md:pb-6">
        <Led text={String(number)} className={number < 1000 ? 'h-11 md:h-16' : 'h-7 md:h-11'} />
        <div role="status" className="min-w-0">
          <p className="m-0 max-w-[30ch] font-display text-[17px] leading-snug tracking-[-0.015em] md:text-[19px]">
            {number ? <span className="sr-only">{number.toLocaleString('pt-BR')} </span> : null}
            {title}
          </p>
          <p className="m-0 mt-1.5 text-[13px] break-words text-fg-3">
            {copy.name}, de {day}
          </p>
        </div>
      </div>
      {modules.map((summary) => {
        const { Icon, label } = MODULES[summary.module]
        const after = summary.inApp + summary.missing.length + (keep === 'file' ? summary.trashed : 0)
        const names = summary.different
        const differs = done
          ? keep === 'app'
            ? names.length === 1
              ? 'Ficou como no app'
              : 'Ficaram como no app'
            : 'Agora como no arquivo'
          : names.length === 1
            ? 'Diferente'
            : 'Diferentes'
        return (
          <section
            key={summary.module}
            aria-label={label}
            className="grid grid-cols-1 items-center gap-x-7 gap-y-2 border-t border-divider p-[18px] min-[1000px]:grid-cols-[210px_minmax(0,1fr)] md:px-7 md:py-6"
          >
            <h2 className="m-0 flex items-center gap-3 font-display text-[15.5px] font-semibold">
              <span className="rounded-field bg-surface-hover grid size-10 shrink-0 place-items-center text-fg-2">
                <Icon size={18} />
              </span>
              <span className="min-w-0">
                {label}
                <span className="block font-sans text-[13px] leading-snug font-normal text-fg-3 tabular">
                  {(done ? after : summary.inApp).toLocaleString('pt-BR')} no app
                  {!done && summary.missing.length
                    ? `, ${summary.missing.length === 1 ? 'falta' : 'faltam'} ${summary.missing.length.toLocaleString('pt-BR')}`
                    : ''}
                </span>
              </span>
            </h2>
            <Mosaic cells={summary.cells} done={done} keep={keep} />
            <div className="flex min-w-0 flex-col gap-1 text-[13.5px] text-fg-2 min-[1000px]:col-start-2">
              <Names label={done ? 'Voltaram' : 'Voltam'} names={summary.missing} />
              <Names label={differs} names={names} />
            </div>
          </section>
        )
      })}
      {modules.length || lost ? (
        <div className="flex flex-col gap-1.5 border-t border-divider px-[18px] py-[18px] text-[13.5px] text-fg-2 md:px-7">
          {modules.length && copy.data.parte === 'geral' ? (
            <p className="m-0">Nos outros módulos não falta nada.</p>
          ) : null}
          {lost ? (
            <Note>
              {plural(lost, 'arquivo de projeto está', 'arquivos de projetos estão')} na lista desta cópia,
              mas sem o conteúdo. {lost === 1 ? 'Não volta.' : 'Não voltam.'}
            </Note>
          ) : null}
        </div>
      ) : null}
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3.5 border-t border-divider px-[18px] pt-4 pb-5 md:px-7 md:pt-5 md:pb-6">
        {done ? (
          <>
            {different ? (
              <p className="m-0 text-[14px] text-fg-2">
                {different === 1
                  ? `O diferente ficou com a versão ${keep === 'app' ? 'do app' : 'do arquivo'}.`
                  : `Os ${different.toLocaleString('pt-BR')} diferentes ${keep === 'app' ? 'ficaram com a versão do app' : 'agora têm a versão do arquivo'}.`}
              </p>
            ) : null}
            <Button onClick={onDone} className="max-md:w-full md:ml-auto">
              Pronto
            </Button>
          </>
        ) : at === 'stopped' ? (
          <>
            <p role="alert" className="m-0 max-w-[52ch] text-[14px] text-fg-2">
              <span aria-hidden="true" className="font-semibold text-danger-fg">
                !{' '}
              </span>
              Parou no meio. O que já voltou está no app, e nada foi apagado. Compare de novo para trazer o
              resto.
            </p>
            <Button onClick={onAgain} className="max-md:w-full md:ml-auto">
              Comparar de novo
            </Button>
          </>
        ) : (
          <>
            {different ? (
              <>
                <p className="m-0 text-[14px] text-fg-2">
                  {different === 1 ? 'No diferente' : `Nos ${different.toLocaleString('pt-BR')} diferentes`},
                  ficar com
                </p>
                <Segmented
                  aria-label="Versão dos itens diferentes"
                  options={[
                    { value: 'app', label: 'A do app' },
                    { value: 'file', label: 'A do arquivo' },
                  ]}
                  value={keep}
                  onChange={setKeep}
                  className={at === 'writing' ? 'pointer-events-none opacity-50' : undefined}
                />
              </>
            ) : null}
            {!online ? (
              <Note>Você está sem internet. Trazer de volta precisa de conexão.</Note>
            ) : waiting ? (
              <Note>
                {plural(
                  waiting,
                  'alteração deste aparelho ainda não subiu',
                  'alterações deste aparelho ainda não subiram',
                )}
                . Espere sincronizar.
              </Note>
            ) : null}
            {count || different ? (
              <Button
                onClick={() => void bring()}
                disabled={!count || at === 'writing' || !online || Boolean(waiting)}
                className="max-md:w-full md:ml-auto"
              >
                {at === 'writing'
                  ? 'Trazendo…'
                  : count
                    ? `Trazer ${plural(count, 'item', 'itens')}`
                    : 'Nada para trazer'}
              </Button>
            ) : (
              <Button variant="outline" onClick={onOther} className="max-md:w-full md:ml-auto">
                Escolher outro arquivo
              </Button>
            )}
          </>
        )}
      </div>
    </Pane>
  )
}
