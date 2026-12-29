import { cn } from '@/lib/cn'

const TONES = {
  done: 'bg-link',
  open: 'bg-planned-dim inset-ring-[1.5px] inset-ring-violet',
  today: 'bg-lume-dim shadow-lume inset-ring-[1.5px] inset-ring-lume',
  late: 'bg-danger/16 inset-ring-[1.5px] inset-ring-danger',
}

/** Um traço, uma tarefa: cheio é feita, contorno é aberta. Só desenho: escreva a contagem ao lado. */
export const Stroke = ({ tone, className }: { tone: keyof typeof TONES; className: string }) => (
  <span aria-hidden="true" className={cn('block shrink-0 rounded-full', TONES[tone], className)} />
)
