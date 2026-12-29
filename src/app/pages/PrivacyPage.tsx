import { type ReactNode } from 'react'
import { Link } from 'react-router'

import { BrandMark, Orb, Pane } from '@/components/ui'

const LINK = 'text-link underline underline-offset-4'

/**
 * Página pública: o Google exige uma política de privacidade para publicar a tela de acesso.
 * Cada frase descreve o que o código faz hoje. Mudou o que é guardado ou enviado, mude aqui.
 */
export function PrivacyPage() {
  return (
    <div className="relative min-h-dvh overflow-hidden">
      <Orb tone="blue" style={{ top: -240, left: '-10%', width: 680, height: 680, opacity: 0.4 }} />
      <Orb tone="violet" style={{ top: -160, right: -180, opacity: 0.3 }} />

      <main className="relative mx-auto flex w-full max-w-[720px] flex-col gap-6 px-4 py-10">
        <Link to="/" className="flex min-h-11 items-center gap-2.5 self-start rounded-control">
          <BrandMark size={32} />
          <span className="font-display text-[17px] font-semibold tracking-[-0.01em]">Personal OS</span>
        </Link>

        <Pane className="gap-7 p-5! md:p-8!">
          <header className="flex flex-col gap-2">
            <h1 className="font-display text-[30px] leading-tight font-semibold tracking-[-0.03em]">
              Política de privacidade
            </h1>
            <p className="text-caption text-fg-3">Atualizada em 28 de dezembro de 2026</p>
            <p className="text-[14px] leading-relaxed text-fg-2">
              O Personal OS é um app pessoal para organizar tarefas, projetos, anotações, ideias, agenda,
              hábitos, treinos, alimentação, estudos, leituras e finanças pessoais. Os dados servem só para o
              app funcionar para você.
            </p>
          </header>

          <Section title="O que o app guarda">
            <li>O seu e-mail, para você entrar.</li>
            <li>
              O que você cria: tarefas, projetos, anotações, ideias, eventos, hábitos, metas, treinos,
              refeições, pratos, listas de compras, cursos, sessões de estudo e revisões.
            </li>
            <li>
              Os arquivos que você põe num projeto, num espaço fechado: cada endereço vale por pouco tempo e
              só o app, com a sua conta, consegue criar um. O conteúdo não fica guardado no aparelho.
            </li>
            <li>
              Os links e atalhos que você salva: o endereço, o nome e a data em que leu. O app não abre nem lê
              essas páginas.
            </li>
            <li>O endereço de aviso dos aparelhos em que você ligou os lembretes.</li>
            <li>
              Uma cópia no seu aparelho, para o app abrir sem internet. Ao sair da conta, o cache das telas é
              apagado.
            </li>
          </Section>

          <Section title="Finanças pessoais">
            <li>
              O app guarda no banco de dados o que você lança: valores, descrições, contas a pagar, categorias
              e os nomes e dias dos cartões. Nunca pede número de cartão nem senha do banco.
            </li>
            <li>
              Nada disso fica guardado no aparelho. Só um lançamento feito sem internet espera na fila até ser
              enviado.
            </li>
            <li>
              O extrato que você importa é lido no próprio aparelho. O arquivo não é enviado nem guardado: só
              vão para o banco de dados os lançamentos que você confirmar.
            </li>
            <li>O aviso de conta ou fatura diz o nome e o dia, sem o valor.</li>
          </Section>

          <Section title="Lixeira e cópia de segurança">
            <li>
              O que você exclui fica na lixeira por 30 dias, e dá para trazer de volta. Depois some de vez,
              sozinho. Você também pode esvaziar antes.
            </li>
            <li>
              A cópia de segurança é montada no seu aparelho e baixada para ele. O app não a envia a lugar
              nenhum: quem tiver o arquivo lê o que está nele, então guarde bem.
            </li>
            <li>
              As finanças saem em outro arquivo, com senha se você quiser. O app não guarda essa senha: sem
              ela, ninguém abre.
            </li>
          </Section>

          <Section title="Google Agenda, se você conectar">
            <li>
              O app lê a lista das suas agendas e os eventos delas. As que você desmarcar são lidas, mas não
              aparecem.
            </li>
            <li>
              Ele cria, muda e apaga no Google os eventos que nasceram aqui. Se você mudar um deles no Google,
              a mudança volta para o app.
            </li>
            <li>
              Os outros eventos do Google aparecem na sua agenda, mas não são gravados no nosso banco. Uma
              cópia pode ficar no seu aparelho por até 7 dias.
            </li>
            <li>A chave de acesso à sua agenda fica criptografada no servidor.</li>
            <li>
              Ao desconectar em Preferências, o app cancela o acesso no Google e apaga a chave. Os eventos já
              criados continuam na sua agenda.
            </li>
            <li>
              O uso desses dados segue a{' '}
              <a
                className={LINK}
                href="https://developers.google.com/terms/api-services-user-data-policy"
                target="_blank"
                rel="noreferrer"
              >
                política de dados do usuário das APIs do Google
              </a>
              , incluindo os requisitos de uso limitado.
            </li>
          </Section>

          <Section title="GitHub, se você conectar">
            <li>
              O app só lê, e só os repositórios que você escolher no GitHub. Ele não muda nada lá e não envia
              seus dados para lá.
            </li>
            <li>
              Ficam guardados o nome do repositório, os títulos e as datas dos commits e dos PRs, quantas
              linhas mudaram e o resultado dos testes e das publicações. O app não abre nem guarda os arquivos
              do código, embora o GitHub exija liberar a leitura deles.
            </li>
            <li>As chaves de acesso ficam criptografadas no servidor.</li>
            <li>
              Você desconecta em Preferências, e o app para de ler na hora. O que já foi lido fica no projeto
              até você tirar o repositório dele. O registro do app fica na sua conta do GitHub, e você o apaga
              lá.
            </li>
          </Section>

          <Section title="Claude, se você conectar">
            <li>
              O app não manda nada ao Claude sozinho. Ele responde ao que o seu Claude pergunta durante uma
              conversa, e a resposta passa a fazer parte dela.
            </li>
            <li>
              O Claude pode ler tarefas, agenda, projetos, anotações, hábitos, treinos, alimentação, estudos,
              ideias e links. Também pode criar e mudar parte disso.
            </li>
            <li>Ele não alcança as finanças nem os arquivos dos projetos, e não apaga nada.</li>
            <li>
              Você desconecta quando quiser, em Preferências, e vale na hora. O que já foi lido continua nas
              suas conversas do Claude, que seguem a{' '}
              <a
                className={LINK}
                href="https://www.anthropic.com/legal/privacy"
                target="_blank"
                rel="noreferrer"
              >
                política da Anthropic
              </a>
              .
            </li>
          </Section>

          <Section title="Por onde os dados passam">
            <li>Supabase, que guarda o banco de dados e os arquivos e cuida do login.</li>
            <li>Vercel, que hospeda o app.</li>
            <li>Google, só se você conectar a agenda.</li>
            <li>GitHub, só se você ligar um repositório a um projeto.</li>
            <li>Anthropic, que faz o Claude, só se você conectar o Claude.</li>
            <li>O serviço de avisos do seu navegador, só para entregar os lembretes.</li>
            <li>
              Ninguém mais. O app não vende dados, não mostra anúncios e não usa ferramentas de análise.
            </li>
          </Section>

          <Section title="Os seus direitos">
            <li>
              Você pode retirar o acesso à agenda quando quiser, em Preferências ou na{' '}
              <a
                className={LINK}
                href="https://myaccount.google.com/connections"
                target="_blank"
                rel="noreferrer"
              >
                sua conta Google
              </a>
              .
            </li>
            <li>
              Para pedir uma cópia ou apagar a sua conta e os seus dados, escreva para o e-mail de suporte que
              aparece na tela de acesso do Google.
            </li>
          </Section>
        </Pane>
      </main>
    </div>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2.5">
      <h2 className="font-display text-[17px] font-semibold tracking-[-0.01em]">{title}</h2>
      <ul className="flex list-disc flex-col gap-2 pl-5 text-[14px] leading-relaxed text-fg-2 marker:text-fg-3">
        {children}
      </ul>
    </section>
  )
}
