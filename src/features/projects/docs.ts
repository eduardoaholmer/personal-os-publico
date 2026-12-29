import { extractLinks, linkHref, linkTo, type Note, plainText, unlink, withoutLead } from '@/features/notes'

import { type ProjectFile } from './files'
import { linksOf, type Project } from './types'

/** O que uma nota ligada a um projeto mostra na folha dela. */
export type DocNote = { note: Note; title: string; excerpt: string }

const refOf = ({ id }: Pick<Project, 'id'>) => ({ type: 'project' as const, id })

/** As notas que citam o projeto, da mais antiga para a que mudou por último. */
export function notesAbout(notes: Note[], project: Pick<Project, 'id'>): DocNote[] {
  const href = `(${linkHref('project', project.id)})`
  return notes
    .filter(
      (note) =>
        !note.deleted_at &&
        // Ler o Markdown de todas as notas custa: a maioria nem tem o endereço.
        note.content.toLowerCase().includes(href) &&
        extractLinks(note.content).some((ref) => ref.type === 'project' && ref.id === project.id),
    )
    .sort((a, b) => a.updated_at.localeCompare(b.updated_at) || a.id.localeCompare(b.id))
    .map((note) => ({
      note,
      title: note.title.trim() || 'Sem título',
      excerpt: plainText(withoutLead(note.content, refOf(project))).slice(0, 400),
    }))
}

/** A nota nova já nasce ligada, com a ligação no começo. */
export const starterNote = (project: Pick<Project, 'id' | 'name'>) =>
  `${linkTo(refOf(project), project.name)}\n\n`

/** Tira a ligação e deixa o texto da pessoa. O marcador que a tela pôs no começo sai inteiro. */
export const withoutProject = (content: string, project: Pick<Project, 'id'>): string =>
  unlink(withoutLead(content, refOf(project)), refOf(project))

/** Os arquivos do projeto, do mais antigo para o mais novo. */
export const filesIn = (files: ProjectFile[], projectId: string): ProjectFile[] =>
  files
    .filter((file) => file.project_id === projectId)
    .sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at) || a.id.localeCompare(b.id))

/** Quantos documentos o projeto tem: é o número da aba. */
export const countDocs = (notes: Note[], files: ProjectFile[], project: Project): number =>
  notesAbout(notes, project).length + filesIn(files, project.id).length + linksOf(project).length
