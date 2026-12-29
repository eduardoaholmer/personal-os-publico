import { type Row, type Rows, type TableName } from './tables'

/** O arquivo que o app lê de volta. As planilhas e os textos ao lado são para a pessoa. */
export const DATA_FILE = 'dados.json'
export const FORMAT = 'personal-os'
export const VERSION = 1

export type Part = 'geral' | 'financas'
export type BackupData = {
  formato: typeof FORMAT
  versao: number
  parte: Part
  /** O instante da cópia, pelo relógio do servidor. */
  criado_em: string
  tabelas: Rows
  /** Onde está, no ZIP, o conteúdo de cada arquivo de projeto. */
  arquivos: Record<string, string>
}

/** O dono sai: quem trouxer de volta é o dono. */
export function withoutOwner(row: Row): Row {
  const copy = { ...row }
  delete copy.user_id
  return copy
}

const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '')
export const textOf = (row: Row | undefined, column: string) => text(row?.[column])
export const rowsOf = (rows: Rows, table: TableName): Row[] => rows[table] ?? []

const RESERVED = /^(con|prn|aux|nul|com\d|lpt\d)$/i

/** Um nome que serve em qualquer sistema, sem apagar os acentos. */
export function fileName(name: string, fallback: string): string {
  const clean = name
    .normalize('NFC')
    // eslint-disable-next-line no-control-regex -- os de controle também não servem em nome de arquivo
    .replace(/[\u0000-\u001f\u007f<>:"/\\|?*]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 100)
    .replace(/[. ]+$/, '')
  return !clean || /^\.+$/.test(clean) || RESERVED.test(clean) ? fallback : clean
}

/** Dois com o mesmo nome na mesma pasta: o segundo ganha um número. */
export function uniquePaths() {
  const taken = new Set<string>()
  return (folder: string, name: string, extension = ''): string => {
    for (let n = 1; ; n += 1) {
      const path = `${folder}/${name}${n > 1 ? ` (${n})` : ''}${extension}`
      // No Windows e no Mac, "Nota" e "nota" são o mesmo arquivo.
      const key = path.toLocaleLowerCase('pt-BR')
      if (taken.has(key)) continue
      taken.add(key)
      return path
    }
  }
}
