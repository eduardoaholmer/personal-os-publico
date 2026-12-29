import { type FormEvent, type ReactNode, useMemo, useState } from 'react'

import { PageHeader } from '@/components/layout'
import {
  Button,
  ErrorState,
  Input,
  Pane,
  Segmented,
  Select,
  SettingsPane,
  Skeleton,
  Switch,
} from '@/components/ui'
import { localTime } from '@/lib/dates'
import { useNow } from '@/lib/useNow'

import { useProfile, useUpdateProfile } from '../hooks'
import { preferencesOf, type Profile } from '../types'

type Props = {
  email?: string
  onSignOut: () => void
  /** Em cima, na largura toda (a cópia de segurança). */
  top?: ReactNode
  /** Blocos de outros módulos sobre o dia (horas livres). */
  day?: ReactNode
  /** Blocos de outros módulos sobre o aparelho (avisos, Google Agenda, instalar). */
  device?: ReactNode
}

/** Fusos do navegador; se não houver a lista, ao menos o atual e o padrão. */
function timeZones(current: string): string[] {
  const all = typeof Intl.supportedValuesOf === 'function' ? Intl.supportedValuesOf('timeZone') : []
  return Array.from(new Set([current, 'America/Sao_Paulo', ...all])).sort((a, b) => a.localeCompare(b))
}

const COLUMN = 'flex min-w-0 flex-col gap-4 md:gap-5'

/** Preferências: de um lado você e o seu dia, do outro este aparelho e a conta. */
export function PreferencesPage({ email, onSignOut, top, day, device }: Props) {
  const profile = useProfile()

  return (
    <>
      <PageHeader title="Preferências" />
      {top}
      <div className="grid items-start gap-4 md:gap-5 min-[73.75rem]:grid-cols-2">
        <div className={COLUMN}>
          {profile.isPending ? (
            <Pane aria-label="Carregando preferências">
              <Skeleton className="h-5 w-32" />
              <Skeleton className="h-11 w-full" />
              <Skeleton className="h-11 w-full" />
            </Pane>
          ) : profile.isError ? (
            <Pane>
              <ErrorState
                title="Não deu para carregar suas preferências"
                description="Confira a conexão e tente de novo."
                onRetry={() => void profile.refetch()}
              />
            </Pane>
          ) : (
            <ProfilePanes profile={profile.data} day={day} />
          )}
        </div>
        <div className={COLUMN}>
          {device}
          <SettingsPane title="Conta">
            <p className="m-0 text-[14px] text-fg-2">
              Conectado como <strong className="font-semibold wrap-anywhere text-fg-1">{email}</strong>
            </p>
            <Button variant="outline" className="self-start" onClick={onSignOut}>
              Sair deste aparelho
            </Button>
          </SettingsPane>
        </div>
      </div>
    </>
  )
}

function ProfilePanes({ profile, day }: { profile: Profile; day?: ReactNode }) {
  const update = useUpdateProfile()
  const now = useNow()
  const [name, setName] = useState(profile.display_name ?? '')
  const zones = useMemo(() => timeZones(profile.timezone), [profile.timezone])
  const transparency = preferencesOf(profile).transparency ?? 'system'
  const nameChanged = name.trim() !== (profile.display_name ?? '')

  function saveName(event: FormEvent) {
    event.preventDefault()
    update.mutate({ display_name: name.trim() || null })
  }

  return (
    <>
      <SettingsPane title="Perfil">
        <form onSubmit={saveName} className="flex flex-wrap items-end gap-3">
          <Input
            label="Como você quer ser chamado"
            hint="Aparece na saudação do dashboard."
            value={name}
            maxLength={80}
            autoComplete="given-name"
            onChange={(event) => setName(event.target.value)}
            className="min-w-0 flex-1 basis-56"
          />
          <Button type="submit" variant="glass" disabled={!nameChanged} className="mb-[22px]">
            Salvar nome
          </Button>
        </form>
      </SettingsPane>

      <SettingsPane title="Data e hora" now={`Agora são ${localTime(now, profile.timezone)}`}>
        <Select
          label="Fuso horário"
          hint="Prazos e o “hoje” das tarefas seguem este fuso."
          value={profile.timezone}
          onChange={(event) => update.mutate({ timezone: event.target.value })}
        >
          {zones.map((zone) => (
            <option key={zone} value={zone}>
              {zone.replaceAll('_', ' ')}
            </option>
          ))}
        </Select>
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <span className="text-[14px] text-fg-1">A semana começa</span>
          <Segmented
            aria-label="A semana começa"
            value={String(profile.week_start)}
            options={[
              { value: '0', label: 'Domingo' },
              { value: '1', label: 'Segunda' },
            ]}
            onChange={(value) => update.mutate({ week_start: Number(value) })}
          />
        </div>
      </SettingsPane>

      {day}

      <SettingsPane title="Aparência">
        <div className="flex flex-col gap-1">
          <Switch
            checked={transparency === 'reduced'}
            onCheckedChange={(checked) =>
              update.mutate({ preferences: { transparency: checked ? 'reduced' : 'system' } })
            }
            label="Transparência reduzida"
          />
          <p className="m-0 text-caption text-fg-3">
            Troca o vidro por superfícies opacas e apaga a luz de fundo. Ligado no sistema, já vale sozinho.
          </p>
        </div>
      </SettingsPane>

      {update.isError ? (
        <p role="alert" className="m-0 text-caption font-medium text-danger-fg">
          <span aria-hidden="true">! </span>Não deu para salvar a última mudança. Tente de novo.
        </p>
      ) : null}
    </>
  )
}
