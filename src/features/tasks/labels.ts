export const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

export const tasksCount = (n: number) => (n ? count(n, 'tarefa', 'tarefas') : 'Nenhuma tarefa')
