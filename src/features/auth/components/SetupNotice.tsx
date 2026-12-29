import { ErrorState } from '@/components/ui'

import { AuthLayout } from './AuthLayout'

/** Aparece quando falta o `.env.local`: diz o que fazer em vez de mostrar uma tela quebrada. */
export function SetupNotice() {
  return (
    <AuthLayout>
      <h1 className="sr-only">Configuração incompleta</h1>
      <ErrorState
        title="Falta conectar o Supabase"
        description={
          <>
            Crie o arquivo <code className="font-mono text-code">.env.local</code> com{' '}
            <code className="font-mono text-code">VITE_SUPABASE_URL</code> e{' '}
            <code className="font-mono text-code">VITE_SUPABASE_ANON_KEY</code> e reinicie o servidor. O passo
            a passo está no README.
          </>
        }
      />
    </AuthLayout>
  )
}
