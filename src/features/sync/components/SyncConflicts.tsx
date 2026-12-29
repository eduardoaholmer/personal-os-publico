import { useEffect, useRef, useState } from 'react'

import { Button } from '@/components/ui'
import { cn } from '@/lib/cn'

import { type Choice, useConflictChoices } from '../conflicts'
import { useConflictUi } from '../store'

/**
 * Escolha de conflito (Estados 05): o mesmo campo mudou em dois lugares (dois aparelhos, ou o
 * app e o Google Agenda). Campos diferentes já se juntaram sozinhos; aqui só aparece o que
 * precisa de decisão. Fechar (Esc) deixa para depois: a faixa de sincronização oferece revisar.
 */
export function SyncConflicts() {
  const choices = useConflictChoices()
  const later = useConflictUi((s) => s.later)
  const postpone = useConflictUi((s) => s.postpone)
  const current = choices.find((c) => !later.includes(c.id)) ?? null
  const open = current !== null
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  }, [open])

  return (
    <dialog
      ref={ref}
      aria-labelledby="conflito-titulo"
      aria-describedby="conflito-campo"
      onCancel={(event) => {
        event.preventDefault()
        if (current) postpone(current.id)
      }}
      className="m-0 h-dvh max-h-none w-full max-w-none flex-col items-center justify-end bg-transparent p-0 text-fg-1 backdrop:bg-bg/60 open:flex md:justify-center md:px-4"
    >
      {current ? (
        <ConflictCard key={current.id} choice={current} onLater={() => postpone(current.id)} />
      ) : null}
    </dialog>
  )
}

function ConflictCard({ choice, onLater }: { choice: Choice; onLater: () => void }) {
  const [busy, setBusy] = useState(false)
  const { fields } = choice
  const single = fields.length === 1
  const fieldNames = fields.map((f) => f.label)
  const fieldText = single ? `campo ${fieldNames[0]}` : `campos ${fieldNames.join(', ')}`

  async function choose(side: 'mine' | 'theirs') {
    setBusy(true)
    // Quem resolve avisa se falhar; a escolha continua aberta.
    await choice[side].choose().catch(() => setBusy(false))
  }

  const side = (which: 'mine' | 'theirs', selected: boolean) => (
    <div
      className={cn(
        'flex flex-col gap-1.5 rounded-card border p-3.5',
        selected ? 'border-accent/60 bg-accent/10' : 'border-line bg-field',
      )}
    >
      <span className="text-caption text-fg-2">{choice[which].heading}</span>
      {fields.map((f) => (
        <span key={f.label} className="flex flex-col">
          {single ? null : <span className="text-caption text-fg-3">{f.label}</span>}
          <span className={cn('font-display font-bold break-words', single ? 'text-[17px]' : 'text-ui')}>
            {f[which]}
          </span>
        </span>
      ))}
    </div>
  )

  return (
    <div className="flex max-h-[92dvh] w-full flex-col gap-4 overflow-y-auto rounded-t-[24px] p-5 pb-[max(20px,env(safe-area-inset-bottom))] glass-strong md:w-[560px] md:max-w-full md:rounded-[24px]">
      <div className="flex flex-col gap-1">
        <h2 id="conflito-titulo" className="m-0 font-display text-[17px] font-bold">
          {choice.title}
        </h2>
        <p id="conflito-campo" className="m-0 text-caption text-fg-2">
          {choice.item ? `${choice.item} · ` : ''}
          {fieldText}
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {side('mine', true)}
        {side('theirs', false)}
      </div>
      <div className="flex flex-wrap gap-3">
        <Button disabled={busy} onClick={() => void choose('mine')} className="max-sm:flex-1">
          {choice.mine.action}
        </Button>
        {choice.theirs.disabled ? null : (
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => void choose('theirs')}
            className="max-sm:flex-1"
          >
            {choice.theirs.action}
          </Button>
        )}
        <Button variant="text" onClick={onLater} className="sm:ml-auto">
          Decidir depois
        </Button>
      </div>
      <p className="m-0 text-caption text-fg-3">
        {choice.theirs.disabled
          ? 'O app não sabe guardar o que está no Google. Para manter como está lá, decida depois e ajuste no Google.'
          : 'A versão descartada fica no histórico.'}
      </p>
    </div>
  )
}
