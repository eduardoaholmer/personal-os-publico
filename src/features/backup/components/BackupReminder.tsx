import { Link } from 'react-router'

import { IconDownload, Pane, quietButton } from '@/components/ui'
import { preferencesOf, useProfile } from '@/features/profile'
import { cn } from '@/lib/cn'
import { useNow } from '@/lib/useNow'

import { overdue } from '../due'

/** Na revisão da semana, só quando a última cópia já tem mais de 30 dias. */
export function BackupReminder() {
  const { data: profile } = useProfile()
  const now = useNow()
  const late = profile ? overdue(preferencesOf(profile).backup ?? {}, profile.created_at, now) : null
  if (late === null) return null
  return (
    <Pane
      aria-label="Cópia de segurança"
      className="flex-row! flex-wrap items-center gap-x-4! gap-y-1! py-3! md:py-3!"
    >
      <IconDownload size={20} className="shrink-0 text-fg-2" />
      <p className="m-0 min-w-0 flex-1 basis-56 text-[14px] text-fg-2 tabular">
        {late === 'never' ? (
          <>
            <b className="font-semibold text-fg-1">Seus dados ainda não têm uma cópia.</b> Leva poucos
            segundos.
          </>
        ) : (
          <>
            <b className="font-semibold text-fg-1">Sua última cópia tem {late} dias.</b> O que mudou desde
            então só existe no app.
          </>
        )}
      </p>
      <Link to="/preferencias#copia" className={cn(quietButton, 'max-md:-ml-1.5')}>
        Fazer uma cópia
      </Link>
    </Pane>
  )
}
