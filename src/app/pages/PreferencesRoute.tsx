import { AssistantSettings } from '@/features/assistant'
import { signOut, useAuth } from '@/features/auth'
import { BackupPane } from '@/features/backup'
import { DayWindowSettings, GoogleCalendarSettings } from '@/features/calendar'
import { PreferencesPage } from '@/features/profile'
import { GitHubSettings } from '@/features/projects'
import { ReminderSettings } from '@/features/reminders'

import { InstallSettings } from './InstallSettings'

/** Preferências com os blocos de outros módulos. */
export function PreferencesRoute() {
  const auth = useAuth()
  const email = auth.status === 'signed-in' ? auth.session.user.email : undefined
  return (
    <PreferencesPage
      email={email}
      onSignOut={() => void signOut()}
      top={<BackupPane />}
      day={<DayWindowSettings />}
      device={
        <>
          <ReminderSettings />
          <GoogleCalendarSettings />
          <GitHubSettings />
          <AssistantSettings />
          <InstallSettings />
        </>
      }
    />
  )
}
