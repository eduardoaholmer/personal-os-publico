import { type NavGroup, type TabEntry } from '@/components/layout'
import {
  IconCalendar,
  IconDashboard,
  IconFork,
  IconHabit,
  IconHome,
  IconIdea,
  IconLibrary,
  IconMore,
  IconNote,
  IconProjects,
  IconReview,
  IconStudy,
  IconTasks,
  IconWallet,
  IconWorkout,
} from '@/components/ui'

/** Só destinos que existem: módulo de fase futura fica fora do menu até existir. */
export const navGroups: NavGroup[] = [
  {
    label: 'Principal',
    items: [
      { to: '/', label: 'Dashboard', icon: <IconDashboard />, end: true },
      { to: '/tarefas', label: 'Tarefas', icon: <IconTasks /> },
      { to: '/agenda', label: 'Calendário', icon: <IconCalendar /> },
      { to: '/projetos', label: 'Projetos', icon: <IconProjects /> },
      { to: '/anotacoes', label: 'Anotações', icon: <IconNote /> },
      { to: '/ideias', label: 'Ideias', icon: <IconIdea /> },
      { to: '/biblioteca', label: 'Biblioteca', icon: <IconLibrary /> },
      { to: '/revisao', label: 'Revisão', icon: <IconReview /> },
    ],
  },
  {
    label: 'Vida',
    items: [
      { to: '/habitos', label: 'Hábitos', icon: <IconHabit /> },
      { to: '/treinos', label: 'Treinos', icon: <IconWorkout /> },
      { to: '/alimentacao', label: 'Alimentação', icon: <IconFork /> },
      { to: '/financas', label: 'Finanças', icon: <IconWallet /> },
      { to: '/estudos', label: 'Estudos', icon: <IconStudy /> },
    ],
  },
]

/** Barra do celular: Início, Agenda, captura, Tarefas, Mais (Projetos fica em Mais). */
export const tabsLeft: TabEntry[] = [
  { to: '/', label: 'Início', icon: <IconHome size={22} />, end: true },
  { to: '/agenda', label: 'Agenda', icon: <IconCalendar size={22} /> },
]

export const tabsRight: TabEntry[] = [
  { to: '/tarefas', label: 'Tarefas', icon: <IconTasks size={22} /> },
  { to: '/mais', label: 'Mais', icon: <IconMore size={22} /> },
]
