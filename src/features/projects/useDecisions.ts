import { useQuery } from '@tanstack/react-query'

import { toast } from '@/components/ui'
import { getSupabase } from '@/lib/supabase'
import { overlay, queueInsert, queueUpdate } from '@/lib/sync/outbox'
import { useRows } from '@/lib/sync/useRows'

import { type Decision, withOption } from './decisions'

const key = ['project_decisions'] as const

type NewDecision = Pick<Decision, 'id' | 'project_id' | 'question'> &
  Partial<Pick<Decision, 'milestone_id' | 'due_on' | 'options'>>
type DecisionPatch = Partial<
  Pick<
    Decision,
    'question' | 'options' | 'choice' | 'reason' | 'due_on' | 'milestone_id' | 'decided_at' | 'deleted_at'
  >
>

/** O registro completo como o banco o criaria. Serve à tela otimista. */
function toRow(decision: NewDecision): Decision {
  const now = new Date().toISOString()
  return {
    user_id: '',
    milestone_id: null,
    options: [],
    choice: null,
    reason: '',
    due_on: null,
    decided_at: null,
    deleted_at: null,
    created_at: now,
    updated_at: now,
    ...decision,
  }
}

async function fetchDecisions(): Promise<Decision[]> {
  const { data, error } = await getSupabase()
    .from('project_decisions')
    .select('*')
    .is('deleted_at', null)
    .order('created_at')
    .order('id')
  if (error) throw error
  const rows = await overlay('project_decisions', data as Decision[], (payload) =>
    toRow(payload as NewDecision),
  )
  return rows.filter((d) => !d.deleted_at)
}

/** Todas as decisões, abertas e tomadas. A tela separa por projeto. */
export function useDecisions() {
  return useQuery({
    queryKey: key,
    queryFn: fetchDecisions,
    select: withoutTrash,
  })
}
const withoutTrash = (list: Decision[]) => list.filter((d) => !d.deleted_at)

const isoNow = () => new Date().toISOString()

/** O que se faz com uma decisão. O que muda de lugar volta com "Desfazer". */
export function useDecisionActions() {
  const { create, update } = useRows<Decision, NewDecision, DecisionPatch>({
    key,
    toRow,
    insert: (decision) => queueInsert('project_decisions', decision, decision.question),
    patch: (id, patch) => queueUpdate('project_decisions', id, patch),
  })
  const put = (id: string, patch: DecisionPatch) => update.mutate({ id, patch })
  const undo = (onClick: () => void) => ({ label: 'Desfazer', onClick })

  return {
    ask(projectId: string, question: string, milestoneId: string | null): string {
      const id = crypto.randomUUID()
      create.mutate({ id, project_id: projectId, question, milestone_id: milestoneId })
      return id
    },
    edit: (decision: Decision, patch: Pick<DecisionPatch, 'question' | 'due_on' | 'milestone_id'>) =>
      put(decision.id, patch),
    /** Falso quando a opção está repetida ou a lista está cheia. */
    addOption({ id, options }: Decision, text: string): boolean {
      const next = withOption(options, text)
      if (next) put(id, { options: next })
      return next !== null
    },
    dropOption({ id, options }: Decision, option: string) {
      put(id, { options: options.filter((o) => o !== option) })
      toast({
        message: 'Opção tirada',
        detail: option,
        action: undo(() => put(id, { options })),
      })
    },
    decide({ id, reason: before }: Decision, choice: string, reason = before) {
      put(id, { choice, reason: reason.trim(), decided_at: isoNow() })
      toast({
        message: 'Decidido',
        detail: choice,
        tone: 'success',
        action: undo(() => put(id, { choice: null, decided_at: null, reason: before })),
      })
    },
    /** Volta para em aberto, sem o prazo que já passou. As opções e o porquê ficam. */
    reopen({ id, choice, decided_at, due_on }: Decision) {
      put(id, { choice: null, decided_at: null, due_on: null })
      toast({
        message: 'Decisão reaberta',
        action: undo(() => put(id, { choice, decided_at, due_on })),
      })
    },
    remove({ id, question }: Decision) {
      put(id, { deleted_at: isoNow() })
      toast({
        message: 'Decisão excluída',
        detail: question,
        action: undo(() => put(id, { deleted_at: null })),
      })
    },
  }
}
export type DecisionActions = ReturnType<typeof useDecisionActions>
