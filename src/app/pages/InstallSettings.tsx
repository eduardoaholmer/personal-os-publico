import { Button, SettingsPane } from '@/components/ui'
import { promptInstall, useInstallPrompt } from '@/lib/pwa'

/** Preferências: instalar o app. Some quando ele já está instalado. */
export function InstallSettings() {
  const { canInstall, installed } = useInstallPrompt()
  if (installed) return null
  return (
    <SettingsPane title="Instalar neste aparelho">
      <p className="m-0 max-w-[60ch] text-[14px] text-fg-2">
        {canInstall
          ? 'O app abre mais rápido, em janela própria, e funciona sem internet.'
          : 'No menu do navegador, use “Instalar app” ou “Adicionar à tela inicial”. No iPhone e no iPad, a opção fica em Compartilhar, no Safari.'}
      </p>
      {canInstall ? (
        <Button variant="glass" className="self-start" onClick={() => void promptInstall()}>
          Instalar
        </Button>
      ) : null}
    </SettingsPane>
  )
}
