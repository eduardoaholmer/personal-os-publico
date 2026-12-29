import { addDays, daysBetween, weekdayName } from '../../../../src/lib/dates.ts'
import { describeFrequency, parseFrequency, scheduledOn } from '../../../../src/lib/frequency.ts'
import { stem } from '../../../../src/lib/text.ts'
import { type Context, pick, tidy } from './context.ts'
import { anyOf } from './db.ts'
import { day, integer, list, must, Refusal, text } from './fields.ts'
import { tool } from './tool.ts'

// Hábitos --------------------------------------------------------------------------

type Habit = {
  id: string
  name: string
  frequency: string
  source: 'manual' | 'workouts'
  pauses: Array<{ from: string; to: string | null }>
  starts_on: string
}
type Log = { id: string; habit_id: string; day: string }
type Goal = {
  id: string
  name: string
  target: number
  source: 'habit' | 'workouts' | 'project'
  habit_id: string | null
  project_id: string | null
  starts_on: string
  ends_on: string | null
}

const HABIT = 'id,name,frequency,source,pauses,starts_on'
/** Até quantos dias atrás o app deixa marcar. */
const MARK_BACK_DAYS = 7

const habitsOf = (ctx: Context) =>
  ctx.db.select<Habit>('habits', HABIT, { workspace_id: ctx.inSpaces() }, { order: 'created_at' })
const logsFrom = (from: string, ctx: Context, ids?: string[]) =>
  ctx.db.select<Log>('habit_logs', 'id,habit_id,day', {
    day: `gte.${from}`,
    habit_id: ids && anyOf(ids),
  })

/** O dia de cada treino terminado, no fuso da pessoa. */
async function workoutDays(from: string, ctx: Context): Promise<string[]> {
  const rows = await ctx.db.select<{ started_at: string }>('workout_sessions', 'started_at', {
    finished_at: 'not.is.null',
    started_at: `gte.${addDays(from, -1)}T00:00:00Z`,
  })
  return rows.map((row) => ctx.dayOf(row.started_at)).filter((on) => on >= from)
}

const doneDays = (habit: Habit, logs: Log[], workouts: string[]) =>
  new Set(
    habit.source === 'workouts'
      ? workouts
      : logs.filter((log) => log.habit_id === habit.id).map((log) => log.day),
  )

function habitOn(habit: Habit, done: Set<string>, on: string, ctx: Context): string {
  if (done.has(on)) return 'feito'
  if (habit.pauses.some((p) => on >= p.from && (p.to === null || on <= p.to))) return 'em pausa'
  const frequency = parseFrequency(habit.frequency)
  if (on < habit.starts_on || !scheduledOn(frequency, on)) return 'não é dia'
  if (frequency.kind === 'week') {
    const first = ctx.week(on)
    const times = Array.from({ length: 7 }, (_, i) => addDays(first, i)).filter((d) => done.has(d)).length
    if (times >= frequency.times) return 'semana completa'
  }
  return on < ctx.today ? 'faltou' : 'falta fazer'
}

/** Como cada hábito está num dia. */
export async function habitsOn(on: string, ctx: Context) {
  const from = ctx.week(on)
  const [habits, logs, workouts] = await Promise.all([
    habitsOf(ctx),
    logsFrom(from, ctx),
    workoutDays(from, ctx),
  ])
  return habits
    .map((habit) => ({
      habito: habit.name,
      situacao: habitOn(habit, doneDays(habit, logs, workouts), on, ctx),
    }))
    .filter(({ situacao }) => situacao !== 'não é dia')
}

async function goalsOf(ctx: Context) {
  const goals = await ctx.db.select<Goal>(
    'goals',
    'id,name,target,source,habit_id,project_id,starts_on,ends_on',
    { workspace_id: ctx.inSpaces() },
    { order: 'created_at' },
  )
  if (!goals.length) return []
  const from = goals.reduce((first, goal) => (goal.starts_on < first ? goal.starts_on : first), ctx.today)
  const habitIds = goals.flatMap((goal) => (goal.habit_id ? [goal.habit_id] : []))
  const projectIds = goals.flatMap((goal) => (goal.project_id ? [goal.project_id] : []))
  const [logs, workouts, tasks, sources] = await Promise.all([
    habitIds.length ? logsFrom(from, ctx, habitIds) : [],
    workoutDays(from, ctx),
    projectIds.length
      ? ctx.db.select<{ project_id: string; completed_at: string }>('tasks', 'project_id,completed_at', {
          project_id: anyOf(projectIds),
          parent_id: 'is.null',
          completed_at: 'not.is.null',
        })
      : [],
    // Um hábito apagado continua contando na meta, e pode ser um que se marca pelos treinos.
    habitIds.length
      ? ctx.db.select<Pick<Habit, 'id' | 'source'>>('habits', 'id,source', {
          deleted_at: undefined,
          id: anyOf(habitIds),
        })
      : [],
  ])
  return goals.map((goal) => {
    const byWorkouts =
      goal.source === 'workouts' || sources.find((h) => h.id === goal.habit_id)?.source === 'workouts'
    const days =
      goal.source === 'project'
        ? tasks
            .filter((task) => task.project_id === goal.project_id)
            .map((task) => ctx.dayOf(task.completed_at))
        : byWorkouts
          ? goal.source === 'workouts'
            ? workouts
            : [...new Set(workouts)]
          : [...new Set(logs.filter((log) => log.habit_id === goal.habit_id).map((log) => log.day))]
    const done = days.filter((on) => on >= goal.starts_on && (!goal.ends_on || on <= goal.ends_on)).length
    return tidy({
      meta: goal.name,
      alvo: goal.target,
      feito: done,
      de: goal.starts_on,
      ate: goal.ends_on,
    })
  })
}

const readHabits = tool({
  name: 'ver_habitos',
  title: 'Ver hábitos e metas',
  description: 'Os hábitos, com os dias feitos no período, e as metas, com quanto já foi feito.',
  kind: 'read',
  fields: { dias: integer('Quantos dias para trás (padrão 30)', 1, 180) },
  async run(args, ctx) {
    const from = addDays(ctx.today, 1 - (args.dias ?? 30))
    // A semana de hoje entra inteira na conta de "3 vezes por semana".
    const since = [from, ctx.week(ctx.today)].sort()[0] as string
    const [habits, logs, workouts, metas] = await Promise.all([
      habitsOf(ctx),
      logsFrom(since, ctx),
      workoutDays(since, ctx),
      goalsOf(ctx),
    ])
    return {
      desde: from,
      habitos: habits.map((habit) => {
        const done = doneDays(habit, logs, workouts)
        return {
          id: habit.id,
          habito: habit.name,
          frequencia: describeFrequency(habit.frequency),
          marcado: habit.source === 'workouts' ? 'sozinho, quando um treino termina' : 'pela pessoa',
          hoje: habitOn(habit, done, ctx.today, ctx),
          dias_feitos: [...done].filter((on) => on >= from).sort(),
        }
      }),
      metas,
    }
  },
})

const markHabit = tool({
  name: 'marcar_habito',
  title: 'Marcar hábito',
  description: `Marca um hábito como feito hoje ou em até ${MARK_BACK_DAYS} dias atrás. Desmarcar é no app.`,
  kind: 'add',
  fields: { habito: must(text('Nome ou id do hábito', 80)), dia: day('O dia (padrão hoje)') },
  async run(args, ctx) {
    const on = args.dia ?? ctx.today
    if (on > ctx.today) throw new Refusal('Não dá para marcar um dia que ainda não chegou.')
    if (daysBetween(on, ctx.today) > MARK_BACK_DAYS)
      throw new Refusal(`Só dá para marcar até ${MARK_BACK_DAYS} dias atrás.`)
    const habit = pick(await habitsOf(ctx), args.habito, 'hábito')
    if (habit.source === 'workouts')
      throw new Refusal('Este hábito se marca sozinho, quando um treino termina.')
    const [marked] = await ctx.db.select<Log>('habit_logs', 'id', {
      habit_id: `eq.${habit.id}`,
      day: `eq.${on}`,
    })
    if (!marked) await ctx.db.insert('habit_logs', { habit_id: habit.id, day: on })
    return { habito: habit.name, dia: on, situacao: marked ? 'já estava feito' : 'feito' }
  },
})

// Treinos --------------------------------------------------------------------------

type Exercise = { name: string; muscle: string; sets: number; reps: number; kg: number; rest: number }
type Entry = { exercise: string; name: string; n: number; reps: number; kg: number }
type Session = {
  name: string
  entries: Entry[]
  notes: string
  started_at: string
  finished_at: string | null
}

const load = (kg: number) => (kg ? `${String(kg).replace('.', ',')} kg` : 'sem carga')

/** "10 × 40 kg, 8 × 45 kg": as séries de cada exercício, na ordem em que foram feitas. */
function setsOf(entries: Entry[]) {
  const by = new Map<string, { exercicio: string; series: string[] }>()
  for (const entry of entries) {
    const row = by.get(entry.exercise) ?? { exercicio: entry.name, series: [] }
    row.series.push(`${entry.reps} × ${load(entry.kg)}`)
    by.set(entry.exercise, row)
  }
  return [...by.values()]
}

const readWorkouts = tool({
  name: 'ver_treinos',
  title: 'Ver treinos',
  description: 'As fichas de treino e os treinos feitos no período, com as séries e as cargas.',
  kind: 'read',
  fields: { dias: integer('Quantos dias para trás (padrão 30)', 1, 180) },
  async run(args, ctx) {
    const from = addDays(ctx.today, 1 - (args.dias ?? 30))
    const [sheets, sessions] = await Promise.all([
      ctx.db.select<{ name: string; focus: string; exercises: Exercise[] }>(
        'workouts',
        'name,focus,exercises',
        { workspace_id: ctx.inSpaces() },
        { order: 'position' },
      ),
      ctx.db.select<Session>(
        'workout_sessions',
        'name,entries,notes,started_at,finished_at',
        { started_at: `gte.${addDays(from, -1)}T00:00:00Z`, finished_at: 'not.is.null' },
        { order: 'started_at.desc' },
      ),
    ])
    return {
      fichas: sheets.map((sheet) =>
        tidy({
          ficha: sheet.name,
          foco: sheet.focus,
          exercicios: sheet.exercises.map(
            (one) => `${one.name}: ${one.sets} × ${one.reps}, ${load(one.kg)}, descanso ${one.rest}s`,
          ),
        }),
      ),
      treinos_feitos: sessions
        .filter((session) => ctx.dayOf(session.started_at) >= from)
        .map((session) =>
          tidy({
            dia: ctx.dayOf(session.started_at),
            treino: session.name,
            minutos: Math.round(
              (Date.parse(session.finished_at ?? '') - Date.parse(session.started_at)) / 60_000,
            ),
            exercicios: setsOf(session.entries),
            observacoes: session.notes,
          }),
        ),
    }
  },
})

// Alimentação ----------------------------------------------------------------------

type Ingredient = { name: string; qty: number | null; unit: string | null }
type Dish = { id: string; name: string; items: Ingredient[]; servings: number; prep_minutes: number | null }
type Meal = { id: string; name: string; at_time: string; hidden: boolean }
type Plan = {
  day: string
  meal_id: string
  place: 'home' | 'out' | 'leftover' | 'skipped'
  dish_id: string | null
  name: string
  portions: number
  eaten_at: string | null
  kcal: number | null
  protein: number | null
  partial: boolean
}
type Grocery = { id: string; key: string; name: string; got: boolean; manual: boolean }

const ingredient = ({ name, qty, unit }: Ingredient) =>
  qty ? `${name} (${String(qty).replace('.', ',')}${unit ? ` ${unit}` : ''})` : name

const dishesOf = (ctx: Context) =>
  ctx.db.select<Dish>('food_dishes', 'id,name,items,servings,prep_minutes', {}, { order: 'name' })

/** As refeições de cada dia do intervalo, na ordem da pessoa. */
export async function mealsIn(from: string, to: string, ctx: Context, dishes?: Dish[]) {
  const [meals, plans, known, prefs] = await Promise.all([
    ctx.db.select<Meal>('food_meals', 'id,name,at_time,hidden', {}, { order: 'position,at_time' }),
    ctx.db.select<Plan>(
      'food_entries',
      'day,meal_id,place,dish_id,name,portions,eaten_at,kcal,protein,partial',
      { day: [`gte.${from}`, `lte.${to}`] },
    ),
    dishes ?? dishesOf(ctx),
    ctx.db.profile<{ preferences: { food_counts_hidden?: boolean } }>('preferences'),
  ])
  // Quem escondeu as contas no app não as recebe por aqui.
  const counts = !prefs?.preferences.food_counts_hidden
  const out: Array<{ dia: string; semana: string; refeicoes: unknown[] }> = []
  for (let on = from; on <= to; on = addDays(on, 1)) {
    const refeicoes = meals.flatMap((meal) => {
      const plan = plans.find((one) => one.day === on && one.meal_id === meal.id)
      if (!plan) return []
      const eaten = Boolean(plan.eaten_at)
      const skipped = plan.place === 'skipped'
      return [
        tidy({
          refeicao: meal.name,
          hora: meal.at_time,
          prato: eaten ? plan.name : (known.find((dish) => dish.id === plan.dish_id)?.name ?? plan.name),
          onde: { home: null, out: 'fora de casa', leftover: 'sobras', skipped: null }[plan.place],
          situacao: skipped ? 'pulou' : eaten ? 'comeu' : 'planejada',
          calorias: counts && eaten && !skipped ? plan.kcal : null,
          proteina_g: counts && eaten && !skipped ? plan.protein : null,
          conta_incompleta: counts && eaten && !skipped && plan.partial,
        }),
      ]
    })
    if (refeicoes.length) out.push({ dia: on, semana: weekdayName(on), refeicoes })
  }
  return out
}

const readFood = tool({
  name: 'ver_alimentacao',
  title: 'Ver alimentação',
  description:
    'As refeições de uma semana, os pratos guardados e o que foi anotado à mão nas compras. O que falta comprar dos pratos é calculado no app e não aparece aqui.',
  kind: 'read',
  fields: { dia: day('Qualquer dia da semana (padrão hoje)') },
  async run(args, ctx) {
    const from = ctx.week(args.dia ?? ctx.today)
    const dishes = await dishesOf(ctx)
    const [days, groceries] = await Promise.all([
      mealsIn(from, addDays(from, 6), ctx, dishes),
      ctx.db.select<Grocery>('food_groceries', 'id,key,name,got,manual', {
        week: `eq.${from}`,
        manual: 'is.true',
      }),
    ])
    return {
      semana_de: from,
      dias: days,
      compras_anotadas: groceries.map((one) => tidy({ item: one.name, comprado: one.got })),
      pratos: dishes.map((dish) =>
        tidy({
          prato: dish.name,
          rende: dish.servings,
          minutos: dish.prep_minutes,
          ingredientes: dish.items.map(ingredient),
        }),
      ),
    }
  },
})

const addGroceries = tool({
  name: 'adicionar_compras',
  title: 'Adicionar às compras',
  description: 'Põe itens na lista de compras da semana. O que já estava na lista não repete.',
  kind: 'add',
  fields: {
    itens: must(list('O que comprar, um item por posição', 30, 80)),
    dia: day('Qualquer dia da semana da compra (padrão hoje)'),
  },
  async run(args, ctx) {
    const week = ctx.week(args.dia ?? ctx.today)
    const rows = await ctx.db.select<Grocery>('food_groceries', 'id,key,name,got,manual', {
      week: `eq.${week}`,
    })
    const added: string[] = []
    const there: string[] = []
    for (const name of args.itens) {
      // A mesma chave do app: "Tomates" e "tomate" são o mesmo item.
      const key = (stem(name) || name.toLowerCase()).slice(0, 80)
      const row = rows.find((one) => one.key === key)
      if (row?.manual && !row.got) {
        there.push(row.name)
        continue
      }
      if (row) {
        const [saved] = await ctx.db.update<Grocery>(
          'food_groceries',
          { id: `eq.${row.id}` },
          { manual: true, got: false },
        )
        Object.assign(row, saved)
      } else {
        rows.push(
          await ctx.db.insert<Grocery>('food_groceries', { week, key, name, manual: true, got: false }),
        )
      }
      added.push(name)
    }
    return { semana_de: week, adicionados: added, ...(there.length ? { ja_estavam: there } : {}) }
  },
})

// Estudos --------------------------------------------------------------------------

type Course = {
  id: string
  name: string
  kind: string
  lessons: Array<{ id: string; module: string; title: string; done_at: string | null }>
}
type Study = {
  course_id: string
  started_at: string
  finished_at: string | null
  paused_ms: number
}
const KINDS: Record<string, string> = {
  online: 'curso online',
  live: 'aulas ao vivo',
  college: 'faculdade',
  book: 'livro',
}

const readStudies = tool({
  name: 'ver_estudos',
  title: 'Ver estudos',
  description: 'Os cursos, com o progresso e a próxima aula, e o tempo estudado no período.',
  kind: 'read',
  fields: { dias: integer('Quantos dias para trás (padrão 30)', 1, 180) },
  async run(args, ctx) {
    const from = addDays(ctx.today, 1 - (args.dias ?? 30))
    const [courses, sessions] = await Promise.all([
      ctx.db.select<Course>(
        'study_courses',
        'id,name,kind,lessons',
        { workspace_id: ctx.inSpaces(), archived_at: 'is.null' },
        { order: 'position' },
      ),
      ctx.db.select<Study>(
        'study_sessions',
        'course_id,started_at,finished_at,paused_ms',
        { started_at: `gte.${addDays(from, -1)}T00:00:00Z`, finished_at: 'not.is.null' },
        { order: 'started_at' },
      ),
    ])
    const recent = sessions.filter((session) => ctx.dayOf(session.started_at) >= from)
    const minutes = (one: Study) =>
      Math.max(0, Date.parse(one.finished_at ?? '') - Date.parse(one.started_at) - one.paused_ms) / 60_000
    return {
      desde: from,
      cursos: courses.map((course) => {
        const next = course.lessons.find((lesson) => !lesson.done_at)
        const own = recent.filter((session) => session.course_id === course.id)
        return tidy({
          curso: course.name,
          tipo: KINDS[course.kind],
          aulas: `${course.lessons.filter((lesson) => lesson.done_at).length} de ${course.lessons.length} feitas`,
          proxima_aula: next && [next.module, next.title].filter(Boolean).join(' › '),
          minutos_estudados: Math.round(own.reduce((sum, one) => sum + minutes(one), 0)),
          dias_estudados: [...new Set(own.map((one) => ctx.dayOf(one.started_at)))],
          abrir: ctx.link(`/estudos?curso=${course.id}`),
        })
      }),
    }
  },
})

export const lifeTools = [readHabits, markHabit, readWorkouts, readFood, addGroceries, readStudies]
