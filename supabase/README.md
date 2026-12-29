# Colocando no ar

O app é um site estático, e o Supabase cuida de banco, login, arquivos e funções. Só a primeira parte é obrigatória. As integrações são opcionais.

Nos exemplos, `<ref>` é o identificador do seu projeto no Supabase e `https://app.exemplo.com` é o endereço do seu app.

## Projeto novo

1. Crie um projeto no [Supabase](https://supabase.com) e ligue-o a esta pasta: `npx supabase login` e `npx supabase link --project-ref <ref>`.
2. Crie as tabelas: `npx supabase db push`.
3. Em Authentication › URL Configuration, ponha o endereço do app em Site URL e `https://app.exemplo.com/auth/callback` em Redirect URLs.
4. Em Authentication › Emails, configure um SMTP próprio e use `templates/magic_link.html` nos modelos "Magic link" e "Confirm signup". É ele que manda o código de 6 dígitos.
5. Publique o app em qualquer host estático com HTTPS, com as variáveis `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` (a chave pública). O `vercel.json` já serve para a Vercel. Em outro host, devolva `index.html` para rotas desconhecidas e não faça cache de `sw.js`.
6. Entre pela primeira vez e **desligue novos cadastros** em Authentication › Sign In / Providers. Sem isso, qualquer pessoa cria conta no seu app.

A chave `service_role` nunca entra no app nem no repositório.

## Funções

A lógica fica em `functions/_shared/` e é testada com `npm run test`. Para rodar no computador, copie `functions/.env.example` para `functions/.env` e use `npm run functions:serve`.

Na nuvem:

1. No SQL Editor, grave o endereço que o banco usa para chamar as funções:

   ```sql
   select vault.create_secret(
     'https://<ref>.supabase.co/functions/v1/calendar-sync',
     'calendar_sync_url',
     'URL da função calendar-sync'
   );
   ```

2. Em Edge Functions › Secrets, crie `APP_URLS=https://app.exemplo.com`. Mais de um endereço vai separado por vírgula, e o primeiro é o usado nos links.
3. Publique: `npm run functions:deploy -- --project-ref <ref>`.

O `--no-verify-jwt` do comando vale para todas as funções, porque elas conferem a sessão sozinhas.

### Lembretes

Dependem só dos passos acima. O banco olha a cada minuto o que vence e chama a função `reminders`, que avisa os aparelhos. O par de chaves do Web Push nasce sozinho e fica no Vault, em `push_vapid_keys`. Não o apague: os aparelhos já ligados parariam de receber.

### Google Agenda

1. No Google Cloud, crie um cliente OAuth do tipo Web com o endereço de volta `https://<ref>.supabase.co/functions/v1/google-oauth/callback`. Para o local, acrescente `http://127.0.0.1:54421/functions/v1/google-oauth/callback`.
2. Deixe a tela de consentimento em "Em produção". Em teste, o Google derruba o acesso a cada 7 dias. A política de privacidade fica em `/privacidade`.
3. Em Edge Functions › Secrets, crie `GOOGLE_CLIENT_ID` e `GOOGLE_CLIENT_SECRET`.

O que muda no Google volta para o app a cada 10 minutos, ou quando alguém abre a agenda.

### GitHub

Não há segredo para configurar. Em Projetos › Código, "Conectar o GitHub" registra um GitHub App só da pessoa, com permissões de leitura, e guarda as chaves no Vault. Vale para repositórios da conta da pessoa, não de organizações. No local, o GitHub não alcança o app, então a tela busca as novidades ao abrir.

### Extrato do banco

A função `bank` lê contas, faturas e lançamentos pela Pluggy e entrega para a prévia de importação. Ela não guarda nada e serve a uma pessoa, a dona das chaves.

Em Edge Functions › Secrets, crie `PLUGGY_CLIENT_ID`, `PLUGGY_CLIENT_SECRET`, `PLUGGY_ITEM_IDS` (separados por vírgula) e `PLUGGY_OWNER_ID` (o "User UID" em Authentication › Users). Com o primeiro e sem algum dos outros, a função não sobe.

### Conector do Claude

A função `mcp` usa o token de quem autorizou, nunca a chave do servidor. As políticas `conector: …` do banco decidem o que ela alcança.

1. Em Authentication › JWT Keys, use uma chave assimétrica (ES256 ou RS256).
2. Em Authentication › OAuth Server, ligue o servidor, ponha `/autorizar` como caminho de autorização e ligue o registro dinâmico de clientes.

Para parar tudo, desligue o OAuth Server.

## Arquivos dos projetos

O conteúdo fica no bucket privado `project-files`, em `user_id/id`, e abre por endereço assinado.

- Não apague objetos do bucket por SQL: some só o registro, e o conteúdo continua ocupando espaço.
- Apagar uma conta não apaga os arquivos dela. Exclua também a pasta com o `user_id` no bucket.
