import { type FormEvent, useEffect, useState } from 'react'
import { Navigate, useLocation } from 'react-router'

import { Button, IconMail, Input } from '@/components/ui'

import {
  authErrorMessage,
  peekNext,
  readPendingEmail,
  safeNext,
  sendMagicLink,
  verifyEmailCode,
  writePendingEmail,
} from './api'
import { AuthLayout } from './components/AuthLayout'
import { FullScreenStatus } from './components/FullScreenStatus'
import { SetupNotice } from './components/SetupNotice'
import { useAuth } from './hooks'

const RESEND_SECONDS = 60
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const CODE_LENGTH = 6

export function LoginPage() {
  const auth = useAuth()
  const location = useLocation()
  const from = safeNext((location.state as { from?: string } | null)?.from)

  const [pendingEmail, setPendingEmail] = useState<string | null>(readPendingEmail)

  if (auth.status === 'unconfigured') return <SetupNotice />
  if (auth.status === 'loading') return <FullScreenStatus label="Carregando sua sessão…" />
  if (auth.status === 'signed-in') return <Navigate to={from ?? peekNext()} replace />

  function showCodeStep(email: string | null) {
    writePendingEmail(email)
    setPendingEmail(email)
  }

  return (
    <AuthLayout>
      {pendingEmail ? (
        <CodeStep email={pendingEmail} next={from} onChangeEmail={() => showCodeStep(null)} />
      ) : (
        <EmailStep next={from} onSent={showCodeStep} />
      )}
    </AuthLayout>
  )
}

function EmailStep({ next, onSent }: { next: string | null; onSent: (email: string) => void }) {
  const [email, setEmail] = useState('')
  const [fieldError, setFieldError] = useState<string>()
  const [formError, setFormError] = useState<string>()
  const [sending, setSending] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const value = email.trim()
    if (!EMAIL_PATTERN.test(value)) {
      setFieldError('Digite um e-mail válido, como nome@exemplo.com.')
      return
    }
    setFieldError(undefined)
    setFormError(undefined)
    setSending(true)
    try {
      await sendMagicLink(value, next ?? undefined)
      onSent(value)
    } catch (error) {
      setFormError(authErrorMessage(error))
    } finally {
      setSending(false)
    }
  }

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-5">
      <header className="flex flex-col gap-2">
        <h1 className="font-display text-[30px] leading-tight font-semibold tracking-[-0.03em]">Entrar</h1>
        <p className="text-[14px] leading-normal text-fg-2">
          Sem senha: enviamos um link de acesso para o seu e-mail.
        </p>
      </header>

      <Input
        label="E-mail"
        type="email"
        name="email"
        autoComplete="email"
        inputMode="email"
        autoCapitalize="none"
        spellCheck={false}
        // eslint-disable-next-line jsx-a11y/no-autofocus -- único campo da tela, é o que a pessoa veio fazer
        autoFocus
        value={email}
        onChange={(event) => setEmail(event.target.value)}
        error={fieldError}
        placeholder="nome@exemplo.com"
      />

      {formError ? <FormError message={formError} /> : null}

      <Button type="submit" disabled={sending} className="w-full">
        {sending ? 'Enviando…' : 'Enviar link de acesso'}
      </Button>

      <p className="text-caption text-fg-3">No primeiro acesso, o link também cria a sua conta.</p>
    </form>
  )
}

function CodeStep({
  email,
  next,
  onChangeEmail,
}: {
  email: string
  next: string | null
  onChangeEmail: () => void
}) {
  const [code, setCode] = useState('')
  const [fieldError, setFieldError] = useState<string>()
  const [formError, setFormError] = useState<string>()
  const [verifying, setVerifying] = useState(false)
  const [resendIn, setResendIn] = useState(RESEND_SECONDS)
  const [resent, setResent] = useState(false)

  useEffect(() => {
    if (resendIn <= 0) return
    const timer = window.setTimeout(() => setResendIn((seconds) => seconds - 1), 1000)
    return () => window.clearTimeout(timer)
  }, [resendIn])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (code.length !== CODE_LENGTH) {
      setFieldError(`O código tem ${CODE_LENGTH} números.`)
      return
    }
    setFieldError(undefined)
    setFormError(undefined)
    setVerifying(true)
    try {
      // Ao dar certo, a sessão muda e a página leva para onde a pessoa queria ir.
      await verifyEmailCode(email, code)
    } catch (error) {
      setFormError(authErrorMessage(error))
      setVerifying(false)
    }
  }

  async function resend() {
    setFormError(undefined)
    setResent(false)
    try {
      await sendMagicLink(email, next ?? undefined)
      setResendIn(RESEND_SECONDS)
      setResent(true)
    } catch (error) {
      setFormError(authErrorMessage(error))
    }
  }

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-5">
      <header className="flex flex-col gap-3">
        <span
          aria-hidden="true"
          className="grid size-[52px] place-items-center rounded-[18px] bg-accent/10 text-link inset-ring inset-ring-accent/35"
        >
          <IconMail size={24} />
        </span>
        <h1 className="font-display text-[30px] leading-tight font-semibold tracking-[-0.03em]">
          Confira seu e-mail
        </h1>
        <p className="text-[14px] leading-normal text-fg-2">
          Enviamos um link para <strong className="font-semibold wrap-anywhere text-fg-1">{email}</strong>.
          Abra no mesmo aparelho para entrar.
        </p>
      </header>

      <Input
        label="Ou digite o código de 6 dígitos"
        name="code"
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={CODE_LENGTH}
        value={code}
        onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, CODE_LENGTH))}
        error={fieldError}
        inputClassName="font-display text-[20px] tracking-[0.3em] tabular"
      />

      {formError ? <FormError message={formError} /> : null}

      <Button type="submit" disabled={verifying} className="w-full">
        {verifying ? 'Entrando…' : 'Entrar com o código'}
      </Button>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button variant="text" size="sm" onClick={onChangeEmail}>
          Usar outro e-mail
        </Button>
        <Button variant="text" size="sm" onClick={resend} disabled={resendIn > 0}>
          {resendIn > 0 ? (
            <span>
              Reenviar em <span className="tabular">{resendIn}</span> s
            </span>
          ) : (
            'Reenviar link'
          )}
        </Button>
      </div>

      <p role="status" className="sr-only">
        {resent ? `Enviamos outro link para ${email}.` : ''}
      </p>
    </form>
  )
}

function FormError({ message }: { message: string }) {
  return (
    <p
      role="alert"
      className="rounded-control bg-danger/8 px-3.5 py-3 text-[13px] leading-normal text-danger-fg inset-ring inset-ring-danger/30"
    >
      <span aria-hidden="true">! </span>
      {message}
    </p>
  )
}
