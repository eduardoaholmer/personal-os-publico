import { MAX_TITLE, MAX_URL } from '@/features/library'

/** O que a captura rápida cria. Só entra aqui o que já tem módulo. */
export type CaptureKind = 'task' | 'note' | 'idea' | 'event' | 'link'

type KindInfo = {
  label: string
  /** Nome e exemplo do campo. */
  field: string
  hint: string
  save: string
  /** Leituras do texto que não valem para este tipo e ficam no título. */
  ignore: string[]
  /** O maior texto que o banco aceita. */
  max: number
}

export const CAPTURE_KINDS: Record<CaptureKind, KindInfo> = {
  task: {
    label: 'Tarefa',
    field: 'O que precisa ser feito?',
    hint: 'Use # para o espaço, ! para a prioridade e escreva datas como hoje, amanhã, sex ou 10h.',
    save: 'Salvar tarefa',
    ignore: [],
    max: 500,
  },
  event: {
    label: 'Evento',
    field: 'O que vai acontecer e quando?',
    hint: 'Escreva o dia e a hora, como sex 19h, 14/1 ou das 15h às 16h30. Sem hora, vale o dia inteiro.',
    save: 'Criar evento',
    ignore: ['priority'],
    max: 300,
  },
  note: {
    label: 'Nota',
    field: 'Sobre o que é a nota?',
    hint: 'Use # para o espaço. O texto vira o título; o resto você escreve na nota.',
    save: 'Salvar nota',
    ignore: ['day', 'time', 'priority'],
    max: 300,
  },
  idea: {
    label: 'Ideia',
    field: 'Qual é a ideia?',
    hint: 'Uma linha basta. Ela entra na etapa Capturada. Use # para o espaço.',
    save: 'Guardar ideia',
    ignore: ['day', 'time', 'priority'],
    max: 300,
  },
  link: {
    label: 'Link',
    field: 'Qual é o endereço?',
    hint: 'Cole um endereço. O que você escrever junto vira o nome. Use # para o espaço.',
    save: 'Salvar link',
    ignore: ['day', 'time', 'priority'],
    max: MAX_URL + MAX_TITLE,
  },
}

export const KIND_ORDER: CaptureKind[] = ['task', 'event', 'note', 'idea', 'link']
