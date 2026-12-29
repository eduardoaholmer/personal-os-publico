import { MAX_ANSWER, stageOf } from '../../../../src/lib/idea-rules.ts'
import {
  cleanUrl,
  type LinkMedium,
  MAX_TITLE,
  mediumOf,
  sameLink,
  titleFromUrl,
} from '../../../../src/lib/web-links.ts'
import { type Context, cut, tidy } from './context.ts'
import { choice, id, must, Refusal, text } from './fields.ts'
import { tool } from './tool.ts'

export type Idea = {
  id: string
  workspace_id: string
  title: string
  notes: string
  stage: string
  for_whom: string
  to_find_out: string
  first_step: string
  became_at: string | null
  created_at: string
}
export type SavedLink = {
  id: string
  workspace_id: string
  kind: 'read' | 'shortcut'
  url: string
  title: string
  notes: string
  medium: LinkMedium | null
  takeaway: string
  read_at: string | null
  created_at: string
}
export const IDEA = 'id,workspace_id,title,notes,stage,for_whom,to_find_out,first_step,became_at,created_at'
export const LINK = 'id,workspace_id,kind,url,title,notes,medium,takeaway,read_at,created_at'

const STAGES = {
  captured: 'capturada',
  evaluating: 'avaliando',
  planned: 'planejada',
}
/** O tipo do link, e como se diz de cada um antes e depois. */
const MEDIA = {
  read: { to: 'para ler', done: 'lido' },
  watch: { to: 'para ver', done: 'visto' },
  listen: { to: 'para ouvir', done: 'ouvido' },
}
const mediumIn = (link: SavedLink): LinkMedium => link.medium ?? mediumOf(link.url)

/** As três perguntas de uma ideia, como na tela de Ideias. */
const answers = {
  para_quem: text('Resposta a "Para quem é?"', MAX_ANSWER),
  falta_descobrir: text('Resposta a "O que falta descobrir?"', MAX_ANSWER),
  primeiro_passo: text('Resposta a "Qual é o primeiro passo?"', MAX_ANSWER),
}
type Answers = { para_quem?: string; falta_descobrir?: string; primeiro_passo?: string }
const answered = (args: Answers): Record<string, unknown> =>
  tidy({ for_whom: args.para_quem, to_find_out: args.falta_descobrir, first_step: args.primeiro_passo })

export const viewIdea = (idea: Idea, ctx: Context) =>
  tidy({
    id: idea.id,
    ideia: idea.title,
    etapa: idea.became_at ? 'saiu do papel' : STAGES[stageOf(idea)],
    para_quem: idea.for_whom,
    falta_descobrir: idea.to_find_out,
    primeiro_passo: idea.first_step,
    observacoes: cut(idea.notes, 500),
    espaco: ctx.spaceName(idea.workspace_id),
    criada_em: ctx.dayOf(idea.created_at),
    abrir: ctx.link(`/ideias?ideia=${idea.id}`),
  })

export const viewLink = (link: SavedLink, ctx: Context) =>
  tidy({
    id: link.id,
    titulo: link.title,
    endereco: link.url,
    situacao: link.kind === 'shortcut' ? 'atalho' : MEDIA[mediumIn(link)][link.read_at ? 'done' : 'to'],
    lido_em: link.read_at ? ctx.dayOf(link.read_at) : null,
    o_que_ficou: link.takeaway,
    salvo_em: ctx.dayOf(link.created_at),
    observacoes: cut(link.notes, 300),
    espaco: ctx.spaceName(link.workspace_id),
    abrir: link.kind === 'read' ? ctx.link(`/biblioteca?livro=${link.id}`) : null,
  })

const listIdeas = tool({
  name: 'listar_ideias',
  title: 'Listar ideias',
  description:
    'As ideias guardadas, com a etapa e as respostas às três perguntas: para quem é, o que falta descobrir e o primeiro passo.',
  kind: 'read',
  fields: { espaco: text('Nome do espaço', 80) },
  async run(args, ctx) {
    const rows = await ctx.db.select<Idea>(
      'ideas',
      IDEA,
      { workspace_id: ctx.inSpaces(args.espaco) },
      { order: 'created_at.desc', limit: 200 },
    )
    return { ideias: rows.map((idea) => viewIdea(idea, ctx)) }
  },
})

const addIdea = tool({
  name: 'criar_ideia',
  title: 'Criar ideia',
  description:
    'Guarda uma ideia. A etapa vem das respostas: nenhuma, capturada; uma ou duas, avaliando; três, planejada.',
  kind: 'add',
  fields: {
    ideia: must(text('A ideia, em uma linha', 300)),
    observacoes: text('Detalhes', 10_000),
    ...answers,
    espaco: text('Nome do espaço', 80),
  },
  async run(args, ctx) {
    const saved = await ctx.db.insert<Idea>('ideas', {
      title: args.ideia,
      notes: args.observacoes ?? '',
      ...answered(args),
      workspace_id: ctx.target(args.espaco).id,
    })
    return { criada: viewIdea(saved, ctx) }
  },
})

const changeIdea = tool({
  name: 'mudar_ideia',
  title: 'Mudar ideia',
  description:
    'Responde às perguntas de uma ideia, troca o texto dela ou acrescenta observações. Só o que for enviado muda, e a etapa acompanha as respostas. Transformar em projeto ou tarefa é no app.',
  kind: 'change',
  fields: {
    id: must(id('O id da ideia')),
    ideia: text('Novo texto da ideia', 300),
    ...answers,
    acrescentar_observacoes: text('Texto que entra no fim das observações', 10_000),
  },
  async run({ id: ideaId, ...args }, ctx) {
    const idea = await ctx.db.one<Idea>('ideas', IDEA, ideaId)
    if (!idea) throw new Refusal('Esta ideia não existe mais.')
    if (idea.became_at) throw new Refusal('Esta ideia já virou projeto ou tarefa. A mudança é lá.')
    if (!Object.keys(args).length) throw new Refusal('Diga o que mudar.')
    const patch: Record<string, unknown> = { ...answered(args), looked_at: ctx.now.toISOString() }
    if (args.ideia) patch.title = args.ideia
    if (args.acrescentar_observacoes) {
      const notes = [idea.notes.trimEnd(), args.acrescentar_observacoes].filter(Boolean).join('\n\n')
      if (notes.length > 20_000) throw new Refusal('As observações desta ideia já estão no limite.')
      patch.notes = notes
    }
    const [saved] = await ctx.db.update<Idea>('ideas', { id: `eq.${idea.id}`, became_at: 'is.null' }, patch)
    if (!saved) throw new Refusal('A ideia mudou no app agora há pouco. Consulte de novo antes de mudar.')
    return { ideia: viewIdea(saved, ctx) }
  },
})

const listLinks = tool({
  name: 'listar_links',
  title: 'Listar links',
  description:
    'Os links da Biblioteca: o que falta ler, ver ou ouvir (padrão), o que já foi lido, com o que ficou de cada um, ou os atalhos.',
  kind: 'read',
  fields: { quais: choice('Quais listar', ['para ler', 'lidos', 'atalhos']) },
  async run(args, ctx) {
    const which = args.quais ?? 'para ler'
    const rows = await ctx.db.select<SavedLink>(
      'saved_links',
      LINK,
      {
        workspace_id: ctx.inSpaces(),
        kind: which === 'atalhos' ? 'eq.shortcut' : 'eq.read',
        read_at: which === 'atalhos' ? undefined : which === 'lidos' ? 'not.is.null' : 'is.null',
      },
      { order: which === 'lidos' ? 'read_at.desc' : 'created_at', limit: 200 },
    )
    return { links: rows.map((link) => viewLink(link, ctx)) }
  },
})

const saveLink = tool({
  name: 'salvar_link',
  title: 'Salvar link',
  description:
    'Guarda um endereço na banca da Biblioteca, para ler, ver ou ouvir depois. Um link que já está lá não repete.',
  kind: 'add',
  fields: {
    endereco: must(text('O endereço, com https://', 2000)),
    titulo: text('Nome do texto', 300),
    observacoes: text('Por que guardar', 2000),
    espaco: text('Nome do espaço', 80),
  },
  async run(args, ctx) {
    const url = cleanUrl(args.endereco)
    if (!url) throw new Refusal('Este endereço não é de uma página da web.')
    const all = await ctx.db.select<SavedLink>('saved_links', LINK)
    const same = all.find((link) => sameLink(link.url, url))
    if (same) return { ja_estava: viewLink(same, ctx) }
    const saved = await ctx.db.insert<SavedLink>('saved_links', {
      url,
      title: args.titulo ?? titleFromUrl(url),
      notes: args.observacoes ?? '',
      workspace_id: ctx.target(args.espaco).id,
    })
    return { salvo: viewLink(saved, ctx) }
  },
})

const changeLink = tool({
  name: 'mudar_link',
  title: 'Mudar link',
  description:
    'Marca um link como lido (ou visto, ou ouvido), devolve à banca, escreve o que ficou dele, troca o título ou o tipo. Só o que for enviado muda.',
  kind: 'change',
  fields: {
    id: must(id('O id do link')),
    situacao: choice('"lido" vale também para visto e ouvido', ['para ler', 'lido']),
    o_que_ficou: text('Uma linha sobre o que ficou dele. Troca a que existir', 600),
    tipo: choice('O tipo, quando o endereço engana', ['ler', 'ver', 'ouvir']),
    titulo: text('Novo título', MAX_TITLE),
  },
  async run({ id: linkId, ...args }, ctx) {
    const link = await ctx.db.one<SavedLink>('saved_links', LINK, linkId)
    if (!link) throw new Refusal('Este link não existe mais.')
    if (!Object.keys(args).length) throw new Refusal('Diga o que mudar.')
    if (link.kind === 'shortcut' && (args.situacao || args.o_que_ficou || args.tipo))
      throw new Refusal('Um atalho só troca de título por aqui.')
    const read = args.situacao ? args.situacao === 'lido' : Boolean(link.read_at)
    if (args.o_que_ficou && !read)
      throw new Refusal(
        'Este link ainda está na banca. Para escrever o que ficou, envie também situacao "lido".',
      )
    const patch: Record<string, unknown> = {}
    if (args.titulo) patch.title = args.titulo
    if (args.o_que_ficou) patch.takeaway = args.o_que_ficou
    // O que já estava lido guarda o dia em que foi.
    if (read !== Boolean(link.read_at)) patch.read_at = read ? ctx.now.toISOString() : null
    if (args.tipo) {
      const medium = ({ ler: 'read', ver: 'watch', ouvir: 'listen' } as const)[args.tipo]
      patch.medium = medium === mediumOf(link.url) ? null : medium
    }
    if (!Object.keys(patch).length) return { sem_mudanca: true, link: viewLink(link, ctx) }
    const [saved] = await ctx.db.update<SavedLink>('saved_links', { id: `eq.${link.id}` }, patch)
    if (!saved) throw new Refusal('Este link não existe mais.')
    return { link: viewLink(saved, ctx) }
  },
})

export const keepTools = [listIdeas, addIdea, changeIdea, listLinks, saveLink, changeLink]
