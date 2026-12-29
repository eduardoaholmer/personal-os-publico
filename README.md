# Personal OS

PWA para organizar vida pessoal, trabalho, projetos e estudos num só lugar. Os módulos usam os mesmos dados: uma tarefa é o mesmo registro na lista, no projeto e na agenda, e a tela inicial mostra o que precisa de atenção agora.

Funciona no computador e no celular, inclusive sem internet. É um projeto pessoal, em português, feito para uma pessoa por instalação. O código está aqui para leitura e para quem quiser rodar o próprio.

## O que faz

- **Dia a dia:** tarefas, calendário com eventos recorrentes, lembretes por notificação, hábitos e metas, revisão semanal.
- **Projetos:** linha do tempo, marcos, quadro Kanban, documentos, decisões e a atividade do repositório no GitHub.
- **Conhecimento:** notas em Markdown, ideias, links para ler e cursos com cronômetro.
- **Vida:** treinos, alimentação e finanças pessoais.
- **Captura rápida:** um campo só. Espaço, prioridade, dia e hora saem do que foi digitado, como em `Revisar proposta amanhã 10h #trabalho !alta`.
- **Integrações opcionais:** Google Agenda nos dois sentidos, GitHub só para leitura, extrato do banco pela Pluggy e um conector MCP para o Claude.
- **Seus dados:** lixeira de 30 dias e cópia de segurança que se restaura pelo app.

## Como funciona

**Sem internet.** Toda mudança aparece na hora e entra numa fila no aparelho (`src/lib/sync/`). Quando a conexão volta, a fila é enviada em ordem. Cada item nasce com um UUID no aparelho, então um reenvio não vira item repetido.

**Conflitos.** Cada mudança leva só os campos alterados e a versão em que se baseou. Campos diferentes se juntam sozinhos. Se o mesmo campo mudou em dois aparelhos, o app pergunta qual vale e guarda a versão descartada.

**Permissões no banco.** Toda tabela de dados tem Row Level Security, e os testes em `supabase/tests/` conferem isso. O conector do Claude usa um token com regras próprias: não lê finanças nem arquivos e não apaga nada, mesmo chamando a API direto.

**Finanças.** Nada fica guardado no aparelho. O extrato importado é lido no navegador, e só vai para o banco o que a pessoa confirmar.

## Stack

React 19, TypeScript, Vite, Tailwind CSS 4, TanStack Query, Zustand e Dexie. Supabase com PostgreSQL, Auth, Storage e Edge Functions. Vitest, pgTAP, Playwright e axe.

| Pasta                   | Conteúdo                                                  |
| ----------------------- | --------------------------------------------------------- |
| `src/app`               | rotas, telas e estrutura da página                        |
| `src/features`          | um diretório por domínio, com dados, regras e componentes |
| `src/lib`               | sincronização, datas, leitura da captura rápida           |
| `src/components/ui`     | componentes compartilhados; `/design` mostra todos        |
| `supabase/migrations`   | tabelas, políticas e funções do banco                     |
| `supabase/functions`    | integrações e servidor MCP                                |
| `supabase/tests`, `e2e` | testes do banco e jornadas de ponta a ponta               |

## Rodando

Requer Node 24 e Docker, para o Supabase local.

```sh
npm install
npm run db:start             # a primeira vez baixa as imagens
cp .env.example .env.local   # e cole a ANON_KEY de `npx supabase status`
npm run dev                  # http://localhost:5190
```

Para só olhar, sem Docker nem conta: `npm run dev:demo` abre em http://localhost:5191 com dados inventados, guardados na memória da aba (`src/demo/`).

O e-mail com o link de acesso não sai da máquina: ele aparece em http://127.0.0.1:54424.

| Comando             | O que faz                                          |
| ------------------- | -------------------------------------------------- |
| `npm run dev`       | servidor de desenvolvimento                        |
| `npm run build`     | checa tipos e gera a versão de produção            |
| `npm run preview`   | serve a versão de produção, com offline de verdade |
| `npm run typecheck` | confere os tipos                                   |
| `npm run lint`      | ESLint, sem tolerar avisos                         |
| `npm run test`      | testes do app e das funções                        |
| `npm run test:db`   | testes do banco, com o Supabase local ligado       |
| `npm run e2e`       | jornadas no navegador, com o Supabase local ligado |
| `npm run db:reset`  | recria o banco local                               |

Para colocar o seu no ar, veja [`supabase/README.md`](supabase/README.md).

## Fontes dos dados

Os valores nutricionais são da tabela TACO (NEPA/UNICAMP), e as medidas caseiras, do IBGE. Os detalhes estão em [`FONTE.md`](src/features/food/data/FONTE.md).

## Licença

[MIT](LICENSE). A licença vale para o código. As tabelas da TACO e do IBGE seguem as condições de quem as publicou.
