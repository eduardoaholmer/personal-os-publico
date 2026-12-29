import { Dashboard, type Guide } from '@/features/dashboard'
import { preferencesOf, useProfile, useTimeZone, useUpdateProfile } from '@/features/profile'
import { useTasks } from '@/features/tasks'
import { useActiveWorkspaces } from '@/features/workspaces'
import { formatLongDate, greetingFor } from '@/lib/dates'
import { promptInstall, useInstallPrompt } from '@/lib/pwa'
import { useNow } from '@/lib/useNow'

function listNames(names: string[]): string {
  if (names.length <= 1) return names.join('')
  return `${names.slice(0, -1).join(', ')} e ${names.at(-1)}`
}

/** Dashboard com a saudação e, enquanto não existe nenhuma tarefa, os primeiros passos. */
export function DashboardPage() {
  const now = useNow()
  const timeZone = useTimeZone()
  const profile = useProfile()
  const updateProfile = useUpdateProfile()
  const { active } = useActiveWorkspaces()
  const tasks = useTasks()
  const install = useInstallPrompt()

  const firstName = profile.data?.display_name?.trim().split(/\s+/)[0]
  const greeting = greetingFor(now, timeZone)
  const showGuide =
    profile.isSuccess &&
    tasks.isSuccess &&
    !preferencesOf(profile.data).onboarding_dismissed_at &&
    !tasks.data.some((task) => !task.deleted_at)

  const guide: Guide = {
    steps: [
      {
        title: 'Criar seus espaços',
        meta: active.length
          ? listNames(active.map((w) => w.name))
          : 'Separe vida pessoal, trabalho e estudos',
        done: active.length > 0,
      },
      { title: 'Guardar a primeira tarefa', meta: 'Neste campo ou no botão Capturar', done: false },
      {
        title: 'Instalar no celular',
        // O convite só aparece quando o navegador oferece; fora disso, o caminho manual.
        meta: install.canInstall
          ? 'Abre mais rápido e funciona sem internet'
          : 'Pelo navegador do celular, use “Adicionar à tela inicial”',
        done: install.installed,
        action: install.canInstall ? { label: 'Instalar', onClick: () => void promptInstall() } : undefined,
      },
    ],
    onDismiss: () =>
      updateProfile.mutate({ preferences: { onboarding_dismissed_at: new Date().toISOString() } }),
  }

  return (
    <Dashboard
      greeting={firstName ? `${greeting}, ${firstName}` : greeting}
      date={formatLongDate(now, timeZone).toLocaleLowerCase('pt-BR')}
      guide={showGuide ? guide : undefined}
    />
  )
}
