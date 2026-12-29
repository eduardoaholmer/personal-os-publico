-- Dados de desenvolvimento. Rodam só no Supabase local (`npm run db:reset`).
-- Nunca copie para cá os dados ilustrativos das telas do canvas.

-- Endereço da função calendar-sync para o gatilho do Google Agenda (pg_net, de dentro do
-- Docker). Na nuvem, o mesmo segredo é criado à mão no SQL Editor.
select vault.create_secret(
  'http://host.docker.internal:54421/functions/v1/calendar-sync',
  'calendar_sync_url',
  'URL da função calendar-sync'
);
