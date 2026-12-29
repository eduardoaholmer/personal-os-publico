import { type FormEvent, useEffect, useId, useRef, useState } from 'react'

import { Button, IconBell, toast } from '@/components/ui'
import { ReminderNotice } from '@/features/reminders'
import { useActiveWorkspaces, useWorkspaceFilter } from '@/features/workspaces'
import { cn } from '@/lib/cn'
import { describeFrequency } from '@/lib/frequency'

import { type HabitOverview, useHabitMutations } from '../hooks'
import { readPhrase } from '../phrase'

/** Criar um hábito escrevendo como se fala. O que foi entendido aparece antes de criar. */
export function NewHabit({
  overview: { today, now, timeZone },
  phone,
  ideas = [],
  focus,
  onFocused,
  onCreated,
}: {
  overview: HabitOverview
  phone: boolean
  /** Exemplos prontos, no primeiro hábito. */
  ideas?: string[]
  /** Veio de um atalho: o cursor já entra no campo. */
  focus: boolean
  onFocused: () => void
  onCreated: (id: string) => void
}) {
  const { create, update } = useHabitMutations(today)
  const { active } = useActiveWorkspaces()
  const { workspace } = useWorkspaceFilter()
  const [text, setText] = useState('')
  const field = useRef<HTMLInputElement>(null)
  const id = useId()
  const phrase = readPhrase(text)

  useEffect(() => {
    if (!focus) return
    field.current?.focus()
    onFocused()
  }, [focus, onFocused])

  function submit(event: FormEvent) {
    event.preventDefault()
    const workspaceId = workspace?.id ?? active[0]?.id
    if (!phrase || !workspaceId) {
      field.current?.focus()
      return
    }
    const habit = crypto.randomUUID()
    create.mutate({
      id: habit,
      starts_on: today,
      workspace_id: workspaceId,
      source: 'manual',
      name: phrase.name,
      frequency: phrase.frequency,
      remind_at: phrase.remindAt,
    })
    setText('')
    onCreated(habit)
    toast({
      message: 'Hábito criado',
      detail: phrase.name,
      action: {
        label: 'Desfazer',
        onClick: () => update.mutate({ id: habit, patch: { deleted_at: new Date().toISOString() } }),
      },
    })
  }

  return (
    <div className="flex flex-col gap-3">
      <form
        onSubmit={submit}
        className="group/new relative flex min-h-[54px] flex-wrap items-center rounded-[18px] note-blank px-1.5 py-1 md:flex-nowrap md:gap-2.5 md:pl-0"
      >
        {!text ? (
          <i
            aria-hidden="true"
            className="pointer-events-none absolute top-[17px] left-[15px] h-[19px] w-0.5 animate-caret bg-lume shadow-lume group-focus-within/new:hidden"
          />
        ) : null}
        <label htmlFor={id} className="sr-only">
          Novo hábito
        </label>
        <input
          ref={field}
          id={id}
          value={text}
          maxLength={160}
          autoComplete="off"
          enterKeyHint="done"
          placeholder={
            phone ? 'Novo hábito: meditar 3x por semana' : 'Novo hábito: meditar 3 vezes por semana às 7h'
          }
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Escape') setText('')
          }}
          className={cn(
            'h-11 min-w-0 flex-[1_1_100%] border-0 bg-transparent px-2.5 text-[16px] text-fg-1 caret-lume outline-none placeholder:text-[15px] placeholder:text-fg-2 focus-visible:shadow-none md:flex-1 md:px-4',
            !text && 'not-focus:indent-2',
          )}
        />
        <div
          className={cn(
            'flex shrink-0 items-center gap-2 max-md:w-full max-md:pr-1 max-md:pb-1.5 max-md:pl-2.5',
            !phrase && 'hidden',
          )}
        >
          {phrase ? (
            <>
              <span
                aria-live="polite"
                className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5 md:gap-2"
              >
                <span className={chip}>{describeFrequency(phrase.frequency)}</span>
                {phrase.remindAt ? (
                  <span className={chip}>
                    <IconBell size={15} />
                    <span className="sr-only">Lembrete às </span>
                    {phrase.remindAt}
                  </span>
                ) : null}
              </span>
              <Button type="submit" size="sm" className="px-4! md:px-[18px]!">
                Criar
              </Button>
            </>
          ) : null}
        </div>
      </form>
      {phrase?.remindAt ? (
        <ReminderNotice when={{ day: today }} before={[0]} timeZone={timeZone} now={now} repeats />
      ) : null}
      {ideas.length ? (
        <div role="group" aria-label="Exemplos" className="flex flex-wrap gap-2">
          {ideas.map((idea) => (
            <button
              key={idea}
              type="button"
              onClick={() => {
                setText(idea)
                field.current?.focus()
              }}
              className="min-h-11 cursor-pointer rounded-full border-0 bg-fill px-4 text-[13.5px] text-fg-2 inset-ring inset-ring-line hover:bg-fill-active hover:text-fg-1 focus-visible:shadow-focus!"
            >
              {idea}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  )
}

const chip =
  'flex h-8 items-center gap-[5px] rounded-full bg-agenda-bar/16 px-2.5 text-[13.5px] whitespace-nowrap md:px-3 text-rope-to'
