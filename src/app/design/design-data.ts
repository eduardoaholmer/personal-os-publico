/* Conteúdo da referência visual em /design, espelhando o artboard
   "Fundação visual". As cores vêm das
   variáveis de tokens.css: a página mostra o valor real em uso. */

export type ColorItem = {
  name: string
  token: string
  use: string
  ratio?: string
  /** Fundo do swatch quando não é só a variável (o vidro, por exemplo). */
  swatch?: string
  /** Variável usada no brilho em volta do swatch. */
  glow?: string
}

export type ColorGroup = { title: string; note: string; items: ColorItem[] }

export const colorGroups: ColorGroup[] = [
  {
    title: 'Fundo e superfícies',
    note: 'Grafite e azul-marinho quase preto. O vidro fica por cima da luz ambiente.',
    items: [
      { name: 'Fundo', token: '--bg', use: 'Base de todas as telas' },
      { name: 'Fundo 2', token: '--bg-2', use: 'Meio do degradê vertical da página' },
      {
        name: 'Vidro',
        token: '--surface',
        use: 'Cards, sidebar, barras e painéis, com desfoque de 24px',
        swatch: 'var(--surface-sheen), var(--surface)',
      },
      { name: 'Sólido', token: '--surface-solid', use: 'Substitui o vidro com transparência reduzida' },
      { name: 'Campo', token: '--field', use: 'Fundo de inputs e itens neutros' },
      { name: 'Linha', token: '--line', use: 'Bordas e divisórias' },
    ],
  },
  {
    title: 'Texto',
    note: 'Contraste medido sobre o vidro. Os três passam no nível AA.',
    items: [
      { name: 'Principal', token: '--text-1', use: 'Títulos, valores e texto importante', ratio: '15.6:1' },
      {
        name: 'Secundário',
        token: '--text-2',
        use: 'Parágrafos de apoio e controles inativos',
        ratio: '8.2:1',
      },
      { name: 'Terciário', token: '--text-3', use: 'Rótulos, legendas e metadados', ratio: '5.5:1' },
      { name: 'Link', token: '--text-link', use: 'Links e ações de texto', ratio: '8.1:1' },
    ],
  },
  {
    title: 'Luz e acentos',
    note: 'As quatro cores da luz ambiente. Também são as cores das séries nos gráficos.',
    items: [
      {
        name: 'Azul',
        token: '--blue',
        use: 'Acento principal, foco e item ativo',
        ratio: '5.6:1',
        glow: '--blue',
      },
      {
        name: 'Ciano',
        token: '--cyan',
        use: 'Luz e segunda série dos gráficos',
        ratio: '10.2:1',
        glow: '--cyan',
      },
      {
        name: 'Roxo',
        token: '--violet',
        use: 'Luz, degradês de progresso',
        ratio: '5.6:1',
        glow: '--violet',
      },
      {
        name: 'Magenta',
        token: '--magenta',
        use: 'Luz e notificação nova',
        ratio: '6.1:1',
        glow: '--magenta',
      },
    ],
  },
  {
    title: 'Estados',
    note: 'Sempre com um texto ou símbolo junto: a cor nunca é a única pista.',
    items: [
      { name: 'Sucesso', token: '--success', use: 'Concluído, sincronizado, salvo', ratio: '9.2:1' },
      {
        name: 'Atenção',
        token: '--warning-text',
        use: 'Prioridade alta, prazo hoje, offline',
        ratio: '12.3:1',
      },
      { name: 'Erro', token: '--danger-text', use: 'Atrasado, falha, campo inválido', ratio: '7.8:1' },
      { name: 'Informação', token: '--info', use: 'Dicas e estado neutro de sistema', ratio: '5.6:1' },
    ],
  },
  {
    title: 'Espaços',
    note: 'Cada espaço tem uma cor, que o usuário pode trocar. Sempre aparece com o nome.',
    items: [
      { name: 'Pessoal', token: '--ws-pessoal', use: 'Vida cotidiana, finanças e treinos' },
      { name: 'Trabalho', token: '--ws-trabalho', use: 'Clientes, reuniões e entregas' },
      { name: 'Projetos pessoais', token: '--ws-projetos', use: 'Apps e experimentos próprios' },
      { name: 'Estudos', token: '--ws-estudos', use: 'Cursos e trilhas de aprendizado' },
    ],
  },
]

export type TypeRow = { role: string; sample: string; className: string; spec: string }

/** Cada linha usa as classes reais do tema (text-display, text-page…). */
export const typeScale: TypeRow[] = [
  {
    role: 'Display',
    sample: 'Boa noite',
    className: 'font-display text-display',
    spec: 'Manrope 600 · 44/1.05 · −0.03em',
  },
  {
    role: 'Título de página',
    sample: '14 – 20 de dezembro',
    className: 'font-display text-page',
    spec: 'Manrope 600 · 38/1.05 · −0.03em',
  },
  {
    role: 'Título de painel',
    sample: 'Revisar proposta do cliente',
    className: 'font-display text-panel',
    spec: 'Manrope 600 · 22/1.25 · −0.02em',
  },
  {
    role: 'Título de widget',
    sample: 'Agenda de hoje',
    className: 'font-display text-widget',
    spec: 'Manrope 600 · 16/1.3',
  },
  {
    role: 'Número',
    sample: 'R$ 2.340',
    className: 'font-display text-metric',
    spec: 'Manrope 600 · 34/1 · tabular-nums',
  },
  {
    role: 'Corpo',
    sample: 'Hoje tem 3 tarefas prioritárias e o treino às 19h.',
    className: 'text-body text-fg-2',
    spec: 'Inter 400 · 15/1.55',
  },
  {
    role: 'Interface',
    sample: 'Todos os espaços',
    className: 'text-ui font-medium',
    spec: 'Inter 500 · 13.5/1.4',
  },
  {
    role: 'Legenda',
    sample: 'Trabalho · 1 h · concluído',
    className: 'text-caption text-fg-3',
    spec: 'Inter 400 · 12/1.4',
  },
  {
    role: 'Rótulo',
    sample: 'Saldo de dezembro',
    className: 'eyebrow',
    spec: 'Inter 500 · 11 · caixa alta · 0.07em',
  },
]

export const radii = [
  { value: '8px', className: 'rounded-tag', use: 'Etiqueta, kbd' },
  { value: '12px', className: 'rounded-item', use: 'Item de menu' },
  { value: '14px', className: 'rounded-control', use: 'Botão, campo' },
  { value: '16px', className: 'rounded-card', use: 'Card interno' },
  { value: '20px', className: 'rounded-widget', use: 'Widget' },
  { value: '24px', className: 'rounded-panel', use: 'Sidebar, modal' },
  { value: '999px', className: 'rounded-full', use: 'Pílula' },
]

export const spacing = [
  { value: 4, use: 'Ícone e texto' },
  { value: 8, use: 'Grupo de chips' },
  { value: 12, use: 'Itens de um card' },
  { value: 16, use: 'Entre widgets' },
  { value: 20, use: 'Padding de widget' },
  { value: 24, use: 'Entre seções' },
  { value: 32, use: 'Margem de página' },
]

export const glassCss = `.glass {
  background:
    linear-gradient(180deg, rgba(255,255,255,.06), rgba(255,255,255,.015)),
    rgba(13,18,34,.62);
  backdrop-filter: blur(24px) saturate(160%);
  border: 1px solid rgba(255,255,255,.09);
  box-shadow: inset 0 1px 0 rgba(255,255,255,.09),
              0 24px 48px -28px rgba(0,0,0,.7);
}
@media (prefers-reduced-transparency: reduce) {
  .glass { backdrop-filter: none; background: #0f1424; }
}`

export const motion = [
  { key: 'Hover e pressionar', value: '120 ms', use: 'Fundo e borda dos controles' },
  { key: 'Controles', value: '200 ms', use: 'Abas, filtros, checkbox, interruptor' },
  {
    key: 'Painéis e modais',
    value: '320 ms',
    use: 'Drawer de detalhes, captura rápida, ⌘K: aparecer e subir 8px',
  },
  {
    key: 'Reorganizar widgets',
    value: '450 ms',
    use: 'Arrastar e redimensionar no dashboard, com mola suave',
  },
  {
    key: 'Curva padrão',
    value: '0.2, 0.8, 0.2, 1',
    use: 'cubic-bezier para tudo; com movimento reduzido, troca direta sem deslocamento',
  },
]

export const a11y = [
  { key: 'Contraste.', value: 'Os três níveis de texto passam no AA sobre o vidro (15.6, 8.2 e 5.5:1).' },
  { key: 'Foco visível.', value: 'Anel de 2px na cor do fundo + 2px azul em todo controle.' },
  { key: 'Toque.', value: 'Alvos de pelo menos 44px, inclusive no desktop.' },
  { key: 'Além da cor.', value: 'Estados levam símbolo ou texto: “! Atrasada”, “↑ Alta”, “✓ Feita”.' },
  {
    key: 'Preferências do sistema.',
    value: 'Transparência reduzida vira superfície sólida; movimento reduzido desliga animações.',
  },
  {
    key: 'Leitura.',
    value: 'Editor, formulários e listas longas usam vidro mais opaco e texto de 14 a 15px.',
  },
]
