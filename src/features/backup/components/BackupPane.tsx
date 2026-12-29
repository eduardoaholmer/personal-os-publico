import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'

import { MODULES } from '@/components/modules'
import {
  Button,
  ErrorState,
  IconCheck,
  IconDownload,
  Input,
  Led,
  Pane,
  quietButton,
  Skeleton,
  Switch,
} from '@/components/ui'
import { cn } from '@/lib/cn'
import { dayAndMonth, daysBetween, localDateKey } from '@/lib/dates'
import { sizeText } from '@/lib/size'
import { useOnline } from '@/lib/sync/useOnline'
import { useOutbox } from '@/lib/sync/useSyncStatus'

import { type BackupStatus } from '../api'
import { outside, useBackup } from '../hooks'
import { MIN_PASSWORD } from '../secret'
import { type SavedFile } from '../store'
import { type Bolt, BOLTS } from '../tables'
import { Note } from './Note'
import { type BoltState, Vault } from './Vault'

/** Quantos módulos aparecem escritos antes de "e mais N". */
const SHOWN = 6

const sum = (counts: Record<Bolt, number>) => BOLTS.reduce((total, bolt) => total + counts[bolt], 0)
const ago = (days: number) => (days <= 0 ? 'hoje' : days === 1 ? 'ontem' : `há ${days} dias`)

/** A cópia de segurança em Preferências: a porta mostra o que já está guardado e o que ainda falta. */
export function BackupPane() {
  const backup = useBackup()
  const { status } = backup
  const { hash } = useLocation()
  // Quem vem do aviso ou da lixeira cai direto aqui.
  useEffect(() => {
    if (hash === '#copia') document.getElementById('copia')?.scrollIntoView({ block: 'start' })
  }, [hash])

  return (
    <Pane
      id="copia"
      aria-label="Cópia de segurança"
      className="grid! scroll-mt-24 grid-cols-1 items-center gap-5 md:gap-9 md:p-7! md:pr-9! min-[60rem]:grid-cols-[minmax(0,430px)_minmax(0,1fr)]"
    >
      {status.data ? (
        <Ready backup={backup} status={status.data} />
      ) : status.isError ? (
        <ErrorState
          title="Não deu para conferir a sua cópia"
          description="Confira a conexão e tente de novo."
          onRetry={() => void status.refetch()}
          className="col-span-full"
        />
      ) : (
        <>
          <Skeleton className="mx-auto aspect-square w-full max-w-[300px] rounded-full md:max-w-[430px]" />
          <div role="status" aria-label="Carregando a cópia de segurança" className="flex flex-col gap-4">
            <Skeleton className="h-8 w-3/4" />
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-11 w-48 rounded-full" />
          </div>
        </>
      )}
    </Pane>
  )
}

function Ready({ backup, status }: { backup: ReturnType<typeof useBackup>; status: BackupStatus }) {
  const { memory, running, timeZone, today, saved } = backup
  const navigate = useNavigate()
  const online = useOnline()
  const waiting = useOutbox().items.length
  const [password, setPassword] = useState('')
  const [shown, setShown] = useState(false)
  const [short, setShort] = useState(false)

  const left = outside(status, backup)
  // Copiando, o que já entrou deixa de contar: é o andamento de verdade.
  const pending = Object.fromEntries(
    BOLTS.map((bolt, i) => [bolt, running && i < running.done ? 0 : left[bolt]]),
  ) as Record<Bolt, number>
  const count = sum(pending)
  const wanted = (bolt: Bolt) =>
    bolt === 'files' ? backup.files : bolt === 'finance' ? backup.finance : true
  const bolts = Object.fromEntries(
    BOLTS.map((bolt, i): [Bolt, BoltState] => {
      if (!wanted(bolt)) return [bolt, 'out']
      const closed = running ? i < running.done : Boolean(memory.at) && !pending[bolt]
      return [bolt, closed ? 'closed' : 'open']
    }),
  ) as Record<Bolt, BoltState>
  const safe = !running && Boolean(memory.at) && !count

  const copiedOn = memory.at ? localDateKey(new Date(memory.at), timeZone) : today
  const days = daysBetween(copiedOn, today)
  const day = days <= 0 ? 'hoje' : dayAndMonth(copiedOn, Number(today.slice(0, 4)))
  const changed = `${count.toLocaleString('pt-BR')} ${count === 1 ? 'item é novo ou mudou' : 'itens são novos ou mudaram'}`
  const { title, sub } = running
    ? {
        title: 'Copiando…',
        sub: `${
          running.done === BOLTS.length
            ? 'Fechando o arquivo.'
            : `Agora: ${MODULES[running.bolt].label}${running.detail ? `, ${running.detail}` : ''}.`
        } Dá para sair desta tela, o app avisa quando terminar.`,
      }
    : !memory.at
      ? {
          title: 'Você ainda não tem uma cópia',
          sub: 'Se algo acontecer com o banco, não há de onde trazer de volta. Leva poucos segundos.',
        }
      : safe
        ? {
            title: 'Seu cofre está fechado',
            sub: `Tudo até ${day} está no arquivo. Guarde fora deste aparelho.`,
          }
        : {
            title: `Última cópia ${ago(days)}`,
            sub: `${days <= 0 ? 'Desde então' : `De ${day} para cá`}, ${changed}. É o que se perderia hoje.`,
          }
  const most = BOLTS.filter((bolt) => pending[bolt]).sort((a, b) => pending[b] - pending[a])
  const [files, money] = [status.modules.files?.total ?? 0, status.modules.finance?.total ?? 0]

  function start() {
    const secret = backup.finance && money ? password : ''
    if (secret && secret.length < MIN_PASSWORD) return setShort(true)
    setShort(false)
    setPassword('')
    backup.start(secret)
  }

  return (
    <>
      <Vault bolts={bolts} turned={running ? running.done : safe ? BOLTS.length : 0}>
        {safe ? (
          <>
            <IconCheck size={44} strokeWidth={2} className="text-success" />
            <span>tudo na cópia</span>
          </>
        ) : (
          <>
            <Led text={String(count)} className={ledSize(count)} />
            <span>
              <span className="sr-only">{count.toLocaleString('pt-BR')} </span>fora da cópia
            </span>
          </>
        )}
      </Vault>
      <div className="flex min-w-0 flex-col gap-[18px]">
        <div role="status">
          <p className="m-0 mb-1.5 text-[13px] text-fg-3">Cópia de segurança</p>
          <h2 className="m-0 font-display text-[22px] leading-[1.15] font-semibold tracking-[-0.03em] text-balance md:text-[26px]">
            {title}
          </h2>
          <p className="m-0 mt-2 max-w-[50ch] text-[15px] leading-normal text-fg-2 tabular">{sub}</p>
        </div>
        {memory.at && !running && most.length ? (
          <ul
            aria-label="O que falta copiar"
            className="m-0 flex list-none flex-wrap gap-x-5 gap-y-2 p-0 text-[14px] text-fg-2"
          >
            {most.slice(0, SHOWN).map((bolt) => {
              const { Icon, label } = MODULES[bolt]
              return (
                <li key={bolt} className="flex items-center gap-2">
                  <Icon size={16} className="text-fg-3" />
                  {label} <b className="font-semibold text-fg-1 tabular">{pending[bolt]}</b>
                </li>
              )
            })}
            {most.length > SHOWN ? <li className="text-fg-3">e mais {most.length - SHOWN}</li> : null}
          </ul>
        ) : null}
        {files || money ? (
          <div className="border-t border-divider">
            {files ? (
              <Choice
                label="Arquivos dos projetos"
                note={`${sizeText(status.files_bytes)} em ${files === 1 ? '1 arquivo' : `${files} arquivos`}`}
                checked={backup.files}
                disabled={Boolean(running)}
                onChange={(on) => backup.choose({ files: on })}
              />
            ) : null}
            {money ? (
              <Choice
                label="Finanças"
                note="Vão num arquivo separado"
                checked={backup.finance}
                disabled={Boolean(running)}
                onChange={(on) => backup.choose({ finance: on })}
              />
            ) : null}
            {money && backup.finance && !running ? (
              <div className="flex flex-wrap items-end gap-x-2 pt-3">
                <Input
                  label="Senha do arquivo de Finanças, se quiser"
                  type={shown ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  error={short ? `Use pelo menos ${MIN_PASSWORD} caracteres, ou deixe em branco` : undefined}
                  hint={password ? 'Se você esquecer, ninguém abre o arquivo. Nem o app.' : undefined}
                  className="min-w-0 flex-1 basis-64 md:max-w-[340px]"
                />
                {password ? (
                  <button
                    type="button"
                    aria-pressed={shown}
                    onClick={() => setShown((on) => !on)}
                    className={cn(quietButton, 'mb-[25px]')}
                  >
                    {shown ? 'Esconder' : 'Mostrar'}
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null}
        <div className="flex flex-wrap items-center gap-2.5">
          <Button onClick={start} disabled={Boolean(running) || !online} className="max-md:flex-1">
            <IconDownload size={16} />
            {memory.at ? 'Baixar cópia' : 'Baixar a primeira cópia'}
          </Button>
          <Button
            variant="outline"
            onClick={() => void navigate('/preferencias/restaurar')}
            className="max-md:flex-1"
          >
            Restaurar de um arquivo
          </Button>
        </div>
        {saved.length ? <Saved files={saved} /> : null}
        {!online ? (
          <Note>Você está sem internet. A cópia vem do servidor: volte quando houver conexão.</Note>
        ) : waiting && !running ? (
          <Note>
            {waiting === 1
              ? '1 alteração deste aparelho ainda não subiu'
              : `${waiting} alterações deste aparelho ainda não subiram`}
            . Só vai na cópia o que já está no servidor.
          </Note>
        ) : backup.failed && !running ? (
          <Note>A última tentativa parou no meio, e nada foi baixado. Tente de novo.</Note>
        ) : null}
      </div>
    </>
  )
}

/** O número cabe no volante, com dois ou com cinco algarismos. */
const ledSize = (count: number) =>
  count < 100
    ? 'h-9 md:h-[46px]'
    : count < 1000
      ? 'h-7 md:h-10'
      : count < 10_000
        ? 'h-6 md:h-8'
        : 'h-[18px] md:h-6'

function Choice({
  label,
  note,
  checked,
  disabled,
  onChange,
}: {
  label: string
  note: string
  checked: boolean
  disabled: boolean
  onChange: (on: boolean) => void
}) {
  return (
    <Switch
      checked={checked}
      disabled={disabled}
      onCheckedChange={onChange}
      className="flex min-h-14 w-full flex-row-reverse justify-between border-b border-divider"
      label={
        <span className="flex flex-col text-[14.5px] font-medium">
          {label}
          <span className="text-[13px] font-normal text-fg-3 tabular">{note}</span>
        </span>
      }
    />
  )
}

/** Se o navegador segurou o download, o arquivo ainda está aqui até fechar o app. */
const Saved = ({ files }: { files: SavedFile[] }) => (
  <ul aria-label="Arquivos desta cópia" className="m-0 flex list-none flex-col p-0">
    {files.map(({ name, size, url }) => (
      <li key={name} className="flex min-h-11 items-center gap-2 text-[13.5px] text-fg-2">
        <span className="min-w-0 truncate">{name}</span>
        <span className="shrink-0 text-fg-3 tabular">{sizeText(size)}</span>
        <a href={url} download={name} className={cn(quietButton, 'ml-auto')}>
          Baixar de novo
        </a>
      </li>
    ))}
  </ul>
)
