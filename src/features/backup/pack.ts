import { dayAndMonth, localDateKey, localTime } from '@/lib/dates'
import { type ZipFile } from '@/lib/zip'

import {
  type BackupData,
  DATA_FILE,
  fileName,
  FORMAT,
  type Part,
  rowsOf,
  textOf,
  uniquePaths,
  VERSION,
} from './format'
import { sheetsOf } from './sheets'
import { type Rows, TABLES } from './tables'

export type Contents = Map<string, Blob>
type Source = {
  rows: Rows
  /** O conteúdo dos arquivos dos projetos, por id. Vazio quando a pessoa não quis levá-los. */
  contents: Contents
  /** Os que têm registro, mas o servidor não tem mais o conteúdo. */
  missing: string[]
  withFiles: boolean
  /** As Finanças: em outro arquivo, deixadas de fora pela pessoa, ou sem nada para levar. */
  finance: 'apart' | 'out' | 'none'
  /** O instante da cópia. */
  now: string
  timeZone: string
}

const isFinance = (table: string) => table.startsWith('finance_')

function dataFile(part: Part, source: Source, paths: Record<string, string>): ZipFile {
  const mine = TABLES.filter((table) => isFinance(table.name) === (part === 'financas'))
  const data: BackupData = {
    formato: FORMAT,
    versao: VERSION,
    parte: part,
    criado_em: source.now,
    tabelas: Object.fromEntries(mine.map(({ name }) => [name, rowsOf(source.rows, name)])),
    arquivos: paths,
  }
  return { path: DATA_FILE, data: JSON.stringify(data, null, 1) }
}

const when = ({ now, timeZone }: Source) => {
  const at = new Date(now)
  return `${dayAndMonth(localDateKey(at, timeZone), 0)}, às ${localTime(at, timeZone)}`
}
const readMe = (lines: string[]): ZipFile => ({
  path: 'LEIA-ME.txt',
  data: `\ufeff${lines.join('\r\n')}\r\n`,
})

const HOW = 'Para trazer de volta: no app, abra Preferências, Cópia de segurança, Restaurar de um arquivo.'

/** Uma nota por arquivo de texto, na pasta em que ela está. */
function noteFiles(rows: Rows): ZipFile[] {
  const pathFor = uniquePaths()
  const folders = new Map(rowsOf(rows, 'note_folders').map((row) => [row.id, textOf(row, 'name')]))
  return rowsOf(rows, 'notes').flatMap((note) => {
    const [title, content] = [textOf(note, 'title'), textOf(note, 'content')]
    if (note.deleted_at || (!title && !content)) return []
    const folder = folders.get(textOf(note, 'folder_id'))
    const firstLine = content.split('\n', 1)[0]?.replace(/^[#>*\-\s]+/, '') ?? ''
    return [
      {
        path: pathFor(
          folder ? `anotacoes/${fileName(folder, 'Pasta')}` : 'anotacoes',
          fileName(title || firstLine.slice(0, 60), 'Sem título'),
          '.md',
        ),
        data: title ? `# ${title}\n\n${content}\n` : `${content}\n`,
        at: new Date(textOf(note, 'updated_at')),
      },
    ]
  })
}

function projectFiles({ rows, contents }: Source): { files: ZipFile[]; paths: Record<string, string> } {
  const pathFor = uniquePaths()
  const projects = new Map(rowsOf(rows, 'projects').map((row) => [row.id, textOf(row, 'name')]))
  const paths: Record<string, string> = {}
  const files = rowsOf(rows, 'project_files').flatMap((row): ZipFile[] => {
    const data = contents.get(row.id)
    if (!data) return []
    const [, name = '', extension = ''] = /^(.*?)(\.[^.]{1,12})?$/.exec(textOf(row, 'name')) ?? []
    const folder = fileName(projects.get(textOf(row, 'project_id')) ?? '', 'Projeto')
    const path = pathFor(`arquivos/${folder}`, fileName(name, 'Arquivo'), fileName(extension, ''))
    paths[row.id] = path
    return [{ path, data, at: new Date(textOf(row, 'created_at')) }]
  })
  return { files, paths }
}

/** O arquivo principal: tudo, menos as Finanças. */
export function packMain(source: Source): ZipFile[] {
  const { files, paths } = projectFiles(source)
  const { missing, withFiles, finance, timeZone } = source
  // O nome do arquivo de Finanças não aparece em planilha deste lado.
  const own = Object.fromEntries(Object.entries(source.rows).filter(([table]) => !isFinance(table)))
  return [
    readMe([
      `Personal OS: cópia de segurança de ${when(source)}.`,
      '',
      'O que há aqui',
      `- ${DATA_FILE}: tudo o que o app lê para trazer de volta. Não mude este arquivo.`,
      '- anotacoes: cada anotação num arquivo de texto.',
      '- planilhas: tarefas, eventos, hábitos e o resto. Abrem no Excel e no Google Planilhas.',
      ...(files.length ? ['- arquivos: os arquivos dos projetos.'] : []),
      '',
      HOW,
      '',
      'O que não está aqui',
      ...(finance === 'none'
        ? []
        : [
            `- Finanças: ${finance === 'apart' ? 'estão no outro arquivo, baixado junto' : 'você escolheu não levar'}.`,
          ]),
      ...(withFiles ? [] : ['- O conteúdo dos arquivos dos projetos: você escolheu não levar.']),
      '- Arquivos que estavam na lixeira, suas preferências e as conexões com o Google, o GitHub e o Claude.',
      ...(missing.length ? [`- Arquivos que não estavam mais no servidor: ${missing.join(', ')}.`] : []),
      '',
      'Este arquivo não tem senha: quem o tiver lê tudo. Guarde num lugar só seu, fora deste aparelho.',
    ]),
    dataFile('geral', source, paths),
    ...noteFiles(source.rows),
    ...sheetsOf(own, timeZone),
    ...files,
  ]
}

export function packFinance(source: Source): ZipFile[] {
  const own = Object.fromEntries(Object.entries(source.rows).filter(([table]) => isFinance(table)))
  return [
    readMe([
      `Personal OS: cópia de segurança das Finanças, de ${when(source)}.`,
      '',
      `- ${DATA_FILE}: tudo o que o app lê para trazer de volta. Não mude este arquivo.`,
      '- planilhas: os lançamentos e as contas. Abrem no Excel e no Google Planilhas.',
      '',
      HOW,
    ]),
    dataFile('financas', source, {}),
    ...sheetsOf(own, source.timeZone),
  ]
}

/** "personal-os-2026-12-27.zip". O com senha tem outro final: só o app abre. */
export function copyName(part: Part, now: string, timeZone: string, locked = false): string {
  const day = localDateKey(new Date(now), timeZone)
  return `personal-os-${part === 'financas' ? 'financas-' : ''}${day}.${locked ? 'cofre' : 'zip'}`
}
