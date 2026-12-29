/**
 * Blocos do dashboard e o layout de cada faixa de tela. O "Agora" não entra na lista: fica sempre no
 * topo. Só entram blocos de módulos que já existem, e Finanças fica de fora: os valores só aparecem
 * na tela dela.
 */
export type WidgetId =
  | 'tarefas'
  | 'olhar'
  | 'habitos'
  | 'refeicoes'
  | 'treino'
  | 'estudos'
  | 'projetos'
  | 'notas'
  | 'ideias'
  | 'leituras'
  | 'atalhos'
export type Breakpoint = 'mobile' | 'tablet' | 'desktop'
export type WidgetEntry = { id: WidgetId; hidden: boolean }

/** `when` diz o que faz o bloco aparecer, quando ele está ligado e ainda não tem o que mostrar. */
export const WIDGETS: Record<WidgetId, { name: string; when?: string }> = {
  tarefas: { name: 'Tarefas' },
  olhar: { name: 'Vale olhar', when: 'Aparece quando algo pede uma decisão' },
  habitos: { name: 'Hábitos', when: 'Aparece quando você cria um hábito' },
  refeicoes: { name: 'Alimentação', when: 'Aparece quando você planeja uma refeição' },
  treino: { name: 'Próximo treino', when: 'Aparece quando você cria uma ficha' },
  estudos: { name: 'Estudos', when: 'Aparece quando você cria um curso' },
  projetos: { name: 'Projetos' },
  notas: { name: 'Notas recentes' },
  ideias: { name: 'Ideias recentes', when: 'Aparece quando você guarda uma ideia' },
  leituras: { name: 'Para ler', when: 'Aparece quando você salva um link' },
  atalhos: { name: 'Atalhos', when: 'Aparece quando você cria um atalho' },
}

const ORDER = Object.keys(WIDGETS) as WidgetId[]

/** Cada faixa guarda a própria ordem; o padrão é o mesmo nas três. */
export const defaultLayout = (): WidgetEntry[] => ORDER.map((id) => ({ id, hidden: false }))

function isWidgetId(value: unknown): value is WidgetId {
  return typeof value === 'string' && (ORDER as string[]).includes(value)
}

/**
 * Junta o que foi salvo com os blocos que existem hoje: descarta os desconhecidos e repetidos, e põe
 * os que surgiram depois logo atrás do vizinho que eles têm no padrão.
 */
export function normalizeLayout(saved: unknown): WidgetEntry[] {
  if (!Array.isArray(saved)) return defaultLayout()
  const out: WidgetEntry[] = []
  for (const item of saved) {
    const id = (item as { id?: unknown } | null)?.id
    if (!isWidgetId(id) || out.some((w) => w.id === id)) continue
    out.push({ id, hidden: Boolean((item as { hidden?: unknown }).hidden) })
  }
  ORDER.forEach((id, i) => {
    if (out.some((w) => w.id === id)) return
    const before = out.findIndex((w) => w.id === ORDER[i - 1])
    out.splice(before + 1, 0, { id, hidden: false })
  })
  return out
}

/** Sobe (-1) ou desce (+1) um widget uma posição. */
export function moveWidget(list: WidgetEntry[], id: WidgetId, delta: -1 | 1): WidgetEntry[] {
  const from = list.findIndex((w) => w.id === id)
  const to = from + delta
  if (from < 0 || to < 0 || to >= list.length) return list
  const next = [...list]
  const [item] = next.splice(from, 1)
  next.splice(to, 0, item as WidgetEntry)
  return next
}

export function toggleWidget(list: WidgetEntry[], id: WidgetId): WidgetEntry[] {
  return list.map((w) => (w.id === id ? { ...w, hidden: !w.hidden } : w))
}

export function breakpointFor(width: number): Breakpoint {
  if (width < 768) return 'mobile'
  if (width < 1280) return 'tablet'
  return 'desktop'
}
