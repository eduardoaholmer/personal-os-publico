import { type ReactNode, useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router'

import { Button, ErrorState, Skeleton } from '@/components/ui'
import { AuthLayout } from '@/features/auth'
import { goTo } from '@/lib/browser'

import { isOver } from '../api'
import { returnsToClaude, siteOf } from '../claude'
import { useAccessRequest, useAnswerRequest } from '../hooks'
import { Reach } from './Reach'

const title = 'm-0 font-display text-[30px] leading-tight font-semibold tracking-[-0.03em]'

function Notice({ heading, children }: { heading: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-3">
      <h1 className={title}>{heading}</h1>
      {children}
      <Link to="/" className="inline-flex min-h-11 items-center self-start text-[14px] font-medium text-link">
        Ir para o início
      </Link>
    </div>
  )
}
const Text = ({ children }: { children: ReactNode }) => (
  <p className="m-0 text-[14px] text-fg-2">{children}</p>
)

const Over = () => (
  <Notice heading="Este pedido não vale mais">
    <Text>Ele venceu ou já foi respondido. Volte ao Claude e toque em Conectar de novo.</Text>
  </Notice>
)

/** Para onde o Supabase manda quem está conectando o Claude: a pessoa vê o que ele alcança e decide. */
export function AuthorizePage() {
  const [params] = useSearchParams()
  const id = params.get('authorization_id')
  return <AuthLayout>{id ? <Request key={id} id={id} /> : <Over />}</AuthLayout>
}

function Request({ id }: { id: string }) {
  const request = useAccessRequest(id)
  const answer = useAnswerRequest(id)
  const [leaving, setLeaving] = useState(false)
  const granted = request.data && 'granted' in request.data ? request.data.granted : null

  function leave(address: string) {
    if (!returnsToClaude(address)) return
    setLeaving(true)
    goTo(address)
  }

  // Já autorizado antes: o Supabase devolve o endereço de volta direto.
  useEffect(() => {
    if (returnsToClaude(granted)) goTo(granted as string)
  }, [granted])

  if (request.isPending)
    return (
      <div role="status" className="flex flex-col gap-4">
        <span className="sr-only">Carregando o pedido…</span>
        <Skeleton className="h-8 w-3/4" />
        <Skeleton className="h-28 w-full" />
        <Skeleton className="h-[46px] w-full rounded-full" />
      </div>
    )
  if (request.isError)
    return isOver(request.error) ? (
      <Over />
    ) : (
      <>
        <h1 className="sr-only">Não deu para abrir o pedido</h1>
        <ErrorState
          title="Não deu para abrir o pedido"
          description="Confira a conexão e tente de novo."
          onRetry={() => void request.refetch()}
        />
      </>
    )
  if (answer.isError && isOver(answer.error)) return <Over />

  const returnTo = 'granted' in request.data ? request.data.granted : request.data.returnTo
  if (!returnsToClaude(returnTo))
    return (
      <Notice heading="! Este pedido não veio do Claude">
        <Text>
          Ele mandaria o acesso para <strong className="break-all text-fg-1">{siteOf(returnTo)}</strong>. Nada
          foi liberado. Se não foi você que abriu este endereço, feche esta página.
        </Text>
      </Notice>
    )
  if (leaving || !('email' in request.data))
    return (
      <div role="status">
        <h1 className={title}>Voltando ao Claude…</h1>
      </div>
    )

  const respond = (allow: boolean) => answer.mutate(allow, { onSuccess: leave })
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <h1 className={title}>Conectar o Claude?</h1>
        <Text>
          O Claude vai usar a conta <strong className="break-all text-fg-1">{request.data.email}</strong>. O
          que ele ler entra na conversa com ele.
        </Text>
      </div>
      <Reach as="h2" />
      {answer.isError ? (
        <p role="alert" className="m-0 text-[14px] text-danger-fg">
          ! Não deu para responder agora. Confira a conexão e tente de novo.
        </p>
      ) : null}
      <div className="flex flex-col gap-2.5">
        <Button onClick={() => respond(true)} disabled={answer.isPending}>
          Conectar
        </Button>
        <Button variant="outline" onClick={() => respond(false)} disabled={answer.isPending}>
          Agora não
        </Button>
      </div>
      <p className="m-0 text-caption text-fg-2">Dá para desconectar quando quiser, em Preferências.</p>
    </div>
  )
}
