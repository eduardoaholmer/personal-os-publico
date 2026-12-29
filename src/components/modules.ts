import {
  IconCalendar,
  IconClip,
  IconFork,
  IconHabit,
  IconIdea,
  IconLibrary,
  IconNote,
  IconProjects,
  IconStar,
  IconStudy,
  IconTasks,
  IconWallet,
  IconWorkout,
} from './ui'

/** Os módulos na ordem do menu, para quem fala do app inteiro (a lixeira e a cópia de segurança). */
export const MODULES = {
  tasks: { label: 'Tarefas', Icon: IconTasks },
  calendar: { label: 'Calendário', Icon: IconCalendar },
  projects: { label: 'Projetos', Icon: IconProjects },
  notes: { label: 'Anotações', Icon: IconNote },
  ideas: { label: 'Ideias', Icon: IconIdea },
  library: { label: 'Biblioteca', Icon: IconLibrary },
  habits: { label: 'Hábitos', Icon: IconHabit },
  workouts: { label: 'Treinos', Icon: IconWorkout },
  food: { label: 'Alimentação', Icon: IconFork },
  studies: { label: 'Estudos', Icon: IconStudy },
  finance: { label: 'Finanças', Icon: IconWallet },
  files: { label: 'Arquivos', Icon: IconClip },
  spaces: { label: 'Espaços', Icon: IconStar },
}
export type ModuleId = keyof typeof MODULES
