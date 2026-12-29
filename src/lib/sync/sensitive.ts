/**
 * Dados que não ficam guardados neste aparelho. Finanças: o cache das telas e as cópias do
 * servidor existem só na memória, enquanto o app está aberto. A única exceção é o que foi
 * criado aqui (um lançamento novo, por exemplo): espera na fila até o servidor receber, para
 * dar para lançar sem internet, e some do aparelho em seguida.
 */
export const isSensitive = (table: unknown) => typeof table === 'string' && table.startsWith('finance_')
