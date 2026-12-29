import { addDays, daysBetween, weekdayName, zonedToUtc } from '../../../../src/lib/dates.ts'
import { occurrencesTouching, type Timed } from '../../../../src/lib/occurrences.ts'
import { describeRule } from '../../../../src/lib/recurrence.ts'
import { type Context, cut, tidy } from './context.ts'
import { day, hour, id, integer, choice, must, Refusal, text } from './fields.ts'
import { dueDay, dueUntil, REPEATS, ruleFor, viewTask } from './tasks.ts'
import { tool } from './tool.ts'

type Event = Timed & {
  id: string
  workspace_id: string
  title: string
  location: string
  notes: string
}

const EVENT =
  'id,workspace_id,title,location,notes,all_day,starts_at,ends_at,starts_on,ends_on,recurrence,recurrence_until,recurrence_skip'

/** O que o app não guarda: dito em toda resposta de agenda, para o Claude não concluir que o dia está livre. */
export const GOOGLE_ONLY = 'Compromissos que estão só no Google Agenda não aparecem aqui.'
const MOST_DAYS = 62

export const viewEvent = (event: Event, on: string, ctx: Context, notes = 200) => {
  const start = event.starts_at ?? ''
  const end = event.ends_at ?? ''
  const last = event.all_day ? event.ends_on : ctx.dayOf(end)
  return tidy({
    id: event.id,
    titulo: event.title,
    dia: on,
    dia_inteiro: event.all_day,
    de: event.all_day ? null : ctx.timeOf(start),
    ate: event.all_day ? null : ctx.timeOf(end),
    ate_dia: last === on ? null : last,
    local: event.location,
    repete: event.recurrence ? describeRule(event.recurrence) : null,
    espaco: ctx.spaceName(event.workspace_id),
    observacoes: cut(event.notes, notes),
    abrir: ctx.link(event.recurrence ? `/agenda?dia=${on}&evento=${event.id}` : `/agenda?evento=${event.id}`),
  })
}

/** Os eventos de um intervalo, com cada ocorrência das séries no dia dela. */
export async function eventsIn(from: string, to: string, ctx: Context) {
  const start = zonedToUtc(from, '00:00', ctx.timeZone).toISOString()
  const end = zonedToUtc(addDays(to, 1), '00:00', ctx.timeZone).toISOString()
  const rows = await ctx.db.select<Event>(
    'events',
    EVENT,
    {
      workspace_id: ctx.inSpaces(),
      or: `(${[
        `and(recurrence.is.null,all_day.is.false,starts_at.lt."${end}",ends_at.gt."${start}")`,
        `and(recurrence.is.null,all_day.is.true,starts_on.lte.${to},ends_on.gte.${from})`,
        'recurrence.not.is.null',
      ].join(',')})`,
    },
    { order: 'created_at' },
  )
  const found = new Map<string, { day: string; event: Event }>()
  for (const row of rows)
    for (let on = from; on <= to; on = addDays(on, 1))
      for (const one of occurrencesTouching(row, on, ctx.timeZone)) {
        // Uma ocorrência de ontem à noite que acabou à meia-noite não é de hoje.
        const inside = one.event.all_day
          ? (one.event.starts_on ?? '') <= to && (one.event.ends_on ?? '') >= from
          : Date.parse(one.event.starts_at ?? '') < Date.parse(end) &&
            Date.parse(one.event.ends_at ?? '') > Date.parse(start)
        if (inside) found.set(`${row.id} ${one.day}`, one)
      }
  const order = ({ day: on, event }: { day: string; event: Event }) =>
    `${on} ${event.all_day ? '' : ctx.timeOf(event.starts_at ?? '')}`
  return [...found.values()].sort((a, b) => order(a).localeCompare(order(b)))
}

const agenda = tool({
  name: 'ver_agenda',
  title: 'Ver agenda',
  description: `Eventos e tarefas com prazo num intervalo de até ${MOST_DAYS} dias. Sem datas, mostra os próximos 7 dias. ${GOOGLE_ONLY}`,
  kind: 'read',
  fields: { de: day('Primeiro dia'), ate: day('Último dia') },
  async run(args, ctx) {
    const from = args.de ?? ctx.today
    const to = args.ate ?? addDays(from, 6)
    if (to < from) throw new Refusal('O último dia vem antes do primeiro.')
    if (daysBetween(from, to) >= MOST_DAYS) throw new Refusal(`Peça no máximo ${MOST_DAYS} dias por vez.`)
    const [events, tasks, projects] = await Promise.all([
      eventsIn(from, to, ctx),
      dueUntil(to, ctx),
      ctx.projects(),
    ])
    const due = tasks.filter((task) => (dueDay(task, ctx) ?? '') >= from)
    return {
      de: from,
      ate: to,
      eventos: events.map((one) => ({ ...viewEvent(one.event, one.day, ctx), semana: weekdayName(one.day) })),
      tarefas_com_prazo: due.map((task) => viewTask(task, ctx, projects)),
      aviso: GOOGLE_ONLY,
    }
  },
})

/** Início e fim, como na captura rápida: sem hora é o dia inteiro; sem hora de fim, dura uma hora. */
function when(
  from: string,
  args: { hora?: string; ate_hora?: string; ate_dia?: string },
  ctx: Context,
): Omit<Timed, 'recurrence' | 'recurrence_until' | 'recurrence_skip'> {
  const { hora, ate_hora, ate_dia } = args
  if (ate_dia && ate_dia < from) throw new Refusal('O evento acaba antes de começar.')
  if (!hora) {
    if (ate_hora) throw new Refusal('Diga também a hora em que começa.')
    return { all_day: true, starts_on: from, ends_on: ate_dia ?? from, starts_at: null, ends_at: null }
  }
  if (ate_dia && !ate_hora) throw new Refusal('Diga também a hora em que acaba.')
  const start = zonedToUtc(from, hora, ctx.timeZone)
  // "das 22h às 2h" termina no dia seguinte.
  const last = ate_dia ?? (ate_hora && ate_hora <= hora ? addDays(from, 1) : from)
  const end = ate_hora ? zonedToUtc(last, ate_hora, ctx.timeZone) : new Date(start.getTime() + 3_600_000)
  if (end <= start) throw new Refusal('O evento acaba antes de começar.')
  return {
    all_day: false,
    starts_at: start.toISOString(),
    ends_at: end.toISOString(),
    starts_on: null,
    ends_on: null,
  }
}

const addEvent = tool({
  name: 'criar_evento',
  title: 'Criar evento',
  description:
    'Cria um evento na agenda. Sem hora, vale o dia inteiro; sem hora de fim, dura uma hora. Com o Google Agenda conectado, o evento aparece lá também.',
  kind: 'add',
  fields: {
    titulo: must(text('Nome do evento', 300)),
    dia: must(day('Dia em que começa')),
    hora: hour('Hora em que começa'),
    ate_hora: hour('Hora em que acaba'),
    ate_dia: day('Dia em que acaba, se for outro'),
    espaco: text('Nome do espaço', 80),
    local: text('Onde', 500),
    observacoes: text('Observações', 20_000),
    repete: choice('Repetição', REPEATS),
    repete_ate: day('Último dia da repetição'),
    avisar_minutos_antes: integer('Aviso no celular, em minutos antes; precisa da hora', 0, 43_200),
  },
  async run(args, ctx) {
    if (args.repete_ate && !args.repete) throw new Refusal('"repete_ate" precisa de "repete".')
    if (args.repete_ate && args.repete_ate < args.dia)
      throw new Refusal('A repetição acaba antes de começar.')
    if (args.avisar_minutos_antes !== undefined && !args.hora) throw new Refusal('O aviso precisa da hora.')
    const saved = await ctx.db.insert<Event>('events', {
      title: args.titulo,
      workspace_id: ctx.target(args.espaco).id,
      ...when(args.dia, args, ctx),
      location: args.local ?? '',
      notes: args.observacoes ?? '',
      recurrence: args.repete ? ruleFor(args.repete, args.dia) : null,
      recurrence_until: args.repete_ate ?? null,
      remind_before: args.avisar_minutos_antes ?? null,
    })
    return { criado: viewEvent(saved, args.dia, ctx) }
  },
})

const changeEvent = tool({
  name: 'mudar_evento',
  title: 'Mudar evento',
  description:
    'Muda um evento que não se repete: título, dia, horário ou local, ou acrescenta observações. Só o que for enviado muda; mudar só a hora de início mantém a duração. Eventos que se repetem são mudados no app.',
  kind: 'change',
  fields: {
    id: must(id('O id do evento')),
    titulo: text('Novo nome', 300),
    dia: day('Novo dia'),
    hora: hour('Nova hora de início'),
    ate_hora: hour('Nova hora de fim'),
    local: text('Novo local', 500),
    acrescentar_observacoes: text('Texto que entra no fim das observações', 10_000),
  },
  async run({ id: eventId, ...args }, ctx) {
    const event = await ctx.db.one<Event>('events', EVENT, eventId)
    if (!event) throw new Refusal('Este evento não existe mais.')
    if (event.recurrence)
      throw new Refusal(
        'Este evento se repete. No app dá para escolher se a mudança vale só para um dia ou para os próximos.',
      )
    if (!Object.keys(args).length) throw new Refusal('Diga o que mudar.')
    const patch: Record<string, unknown> = {}
    if (args.titulo) patch.title = args.titulo
    if (args.local) patch.location = args.local
    if (args.acrescentar_observacoes) {
      const notes = [event.notes.trimEnd(), args.acrescentar_observacoes].filter(Boolean).join('\n\n')
      if (notes.length > 20_000) throw new Refusal('As observações deste evento já estão no limite.')
      patch.notes = notes
    }
    if (args.dia || args.hora || args.ate_hora) Object.assign(patch, moved(event, args, ctx))
    const [saved] = await ctx.db.update<Event>('events', { id: `eq.${event.id}` }, patch)
    if (!saved) throw new Refusal('Este evento não existe mais.')
    return { evento: viewEvent(saved, saved.starts_on ?? ctx.dayOf(saved.starts_at ?? ''), ctx) }
  },
})

/** Outro dia ou outra hora, com a mesma duração quando só o começo muda. */
function moved(event: Event, args: { dia?: string; hora?: string; ate_hora?: string }, ctx: Context) {
  if (event.all_day) {
    const first = event.starts_on ?? ctx.today
    const from = args.dia ?? first
    if (args.hora || args.ate_hora) return when(from, args, ctx)
    return when(from, { ate_dia: addDays(from, daysBetween(first, event.ends_on ?? first)) }, ctx)
  }
  const [start, end] = [event.starts_at ?? '', event.ends_at ?? '']
  const from = args.dia ?? ctx.dayOf(start)
  const hora = args.hora ?? ctx.timeOf(start)
  if (args.ate_hora) return when(from, { hora, ate_hora: args.ate_hora }, ctx)
  const at = zonedToUtc(from, hora, ctx.timeZone).getTime()
  return {
    starts_at: new Date(at).toISOString(),
    ends_at: new Date(at + Date.parse(end) - Date.parse(start)).toISOString(),
  }
}

export const agendaTools = [agenda, addEvent, changeEvent]
