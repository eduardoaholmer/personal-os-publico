-- Funções do Google Agenda: quem pode chamar, estado da conexão, gravação condicional
-- do vínculo e "Tentar de novo".
begin;
create extension if not exists pgtap with schema extensions;

select plan(22);

insert into auth.users (id, instance_id, aud, role, email)
values
  ('a0000000-0000-4000-8000-00000000000a', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'ana@exemplo.test'),
  ('b0000000-0000-4000-8000-00000000000b', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'bia@exemplo.test');

insert into public.workspaces (id, user_id, name) values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-00000000000a', 'Pessoal da Ana');

set local role authenticated;
set local request.jwt.claims to '{"sub": "a0000000-0000-4000-8000-00000000000a", "role": "authenticated"}';

select is(public.google_calendar_status() ->> 'connected', 'false', 'sem conta, não está conectado');

reset role;
select lives_ok(
  $$ select public.gcal_save_account('a0000000-0000-4000-8000-00000000000a', 'ana@gmail.test', 'tok-1',
       array['https://www.googleapis.com/auth/calendar.events'], 'familia@group.calendar.google.com') $$,
  'o servidor salva a conta'
);

set local role authenticated;
select is(public.google_calendar_status() ->> 'email', 'ana@gmail.test', 'conectado mostra o e-mail');
select is(
  (select preferences ->> 'gcal_target_calendar_id' from public.profiles),
  'familia@group.calendar.google.com',
  'conectar grava a agenda de destino'
);

reset role;
select public.gcal_save_account('a0000000-0000-4000-8000-00000000000a', 'ana@gmail.test', 'tok-2',
  array['https://www.googleapis.com/auth/calendar.events'], 'outra@group.calendar.google.com');
select is(
  (select preferences ->> 'gcal_target_calendar_id' from public.profiles
    where id = 'a0000000-0000-4000-8000-00000000000a'),
  'familia@group.calendar.google.com',
  'reconectar mantém a agenda escolhida'
);

set local role service_role;
select is(
  public.gcal_account('a0000000-0000-4000-8000-00000000000a') ->> 'refresh_token',
  'tok-2',
  'o servidor lê o token novo do Vault'
);
select ok(
  (public.gcal_server_secrets() ->> 'sync_secret') is not null
    and (public.gcal_server_secrets() ->> 'state_secret') is not null,
  'os dois segredos gerados existem'
);

set local role authenticated;
select throws_ok(
  $$ select public.gcal_account('a0000000-0000-4000-8000-00000000000a') $$,
  '42501',
  null,
  'o app não lê o token'
);
select throws_ok(
  $$ insert into public.calendar_links (source_type, source_id) values ('task', gen_random_uuid()) $$,
  '42501',
  null,
  'o app não escreve vínculos'
);

insert into public.events (id, workspace_id, title, starts_at, ends_at)
values ('aaaaaaaa-2222-4000-8000-0000000000e1', 'aaaaaaaa-0000-4000-8000-000000000001', 'Dentista',
        now() + interval '1 day', now() + interval '1 day 1 hour');
select is((select count(*) from public.calendar_links), 1::bigint, 'Ana vê o próprio vínculo');

set local request.jwt.claims to '{"sub": "b0000000-0000-4000-8000-00000000000b", "role": "authenticated"}';
select is((select count(*) from public.calendar_links), 0::bigint, 'Bia não vê vínculos da Ana');

-- O servidor não lê calendar_links direto: usa gcal_sync_context, como a função calendar-sync.
set local role service_role;
select is(
  (public.gcal_sync_context('a0000000-0000-4000-8000-00000000000a', 'event',
     'aaaaaaaa-2222-4000-8000-0000000000e1') -> 'wanted')::boolean,
  true,
  'o contexto diz que o evento deve estar na agenda'
);
select is(
  public.gcal_finish_link('a0000000-0000-4000-8000-00000000000a', 'event',
    'aaaaaaaa-2222-4000-8000-0000000000e1', '2000-01-01',
    '{"outcome": "synced", "google_calendar_id": "c1", "google_event_id": "posx"}'::jsonb),
  false,
  'vínculo que mudou desde a leitura não é gravado'
);
select is(
  public.gcal_finish_link('a0000000-0000-4000-8000-00000000000a', 'event',
    'aaaaaaaa-2222-4000-8000-0000000000e1',
    (public.gcal_sync_context('a0000000-0000-4000-8000-00000000000a', 'event',
      'aaaaaaaa-2222-4000-8000-0000000000e1') -> 'link' ->> 'updated_at')::timestamptz,
    '{"outcome": "synced", "google_calendar_id": "c1", "google_event_id": "posx"}'::jsonb),
  true,
  'vínculo sem mudança é gravado'
);
select is(
  public.gcal_sync_context('a0000000-0000-4000-8000-00000000000a', 'event',
      'aaaaaaaa-2222-4000-8000-0000000000e1') -> 'link' ->> 'status',
  'synced',
  'o vínculo fica synced'
);

select public.gcal_finish_link('a0000000-0000-4000-8000-00000000000a', 'event',
  'aaaaaaaa-2222-4000-8000-0000000000e1',
  (public.gcal_sync_context('a0000000-0000-4000-8000-00000000000a', 'event',
      'aaaaaaaa-2222-4000-8000-0000000000e1') -> 'link' ->> 'updated_at')::timestamptz,
  '{"outcome": "gone"}'::jsonb);

set local role authenticated;
set local request.jwt.claims to '{"sub": "a0000000-0000-4000-8000-00000000000a", "role": "authenticated"}';
select public.retry_calendar_link('event', 'aaaaaaaa-2222-4000-8000-0000000000e1');
select is(
  (select status from public.calendar_links where source_id = 'aaaaaaaa-2222-4000-8000-0000000000e1'),
  'pending',
  '"Pôr na agenda de novo" volta para pending'
);
select ok(
  (select google_event_id is null and google_calendar_id is null
     from public.calendar_links where source_id = 'aaaaaaaa-2222-4000-8000-0000000000e1'),
  'e esquece o evento apagado no Google (o espelho cria de novo)'
);

set local role service_role;
select public.gcal_mark_revoked('a0000000-0000-4000-8000-00000000000a');
set local role authenticated;
select is(public.google_calendar_status() ->> 'status', 'revoked', 'token recusado aparece como desconectado');
select is(
  (select error from public.calendar_links where source_id = 'aaaaaaaa-2222-4000-8000-0000000000e1'),
  'Reconecte o Google Agenda',
  'vínculos pendentes pedem para reconectar'
);

update public.events set deleted_at = now() where id = 'aaaaaaaa-2222-4000-8000-0000000000e1';
reset role;
select public.gcal_save_account('a0000000-0000-4000-8000-00000000000a', 'ana@gmail.test', 'tok-3',
  array['https://www.googleapis.com/auth/calendar.events'], 'familia@group.calendar.google.com');
select is(
  (select status from public.calendar_links where source_id = 'aaaaaaaa-2222-4000-8000-0000000000e1'),
  'removing',
  'reconectar tira do Google o que foi apagado com a conexão caída'
);

set local role service_role;
select public.gcal_delete_account('a0000000-0000-4000-8000-00000000000a');
set local role authenticated;
select is(public.google_calendar_status() ->> 'connected', 'false', 'desconectar apaga a conta');
select is((select count(*) from public.calendar_links), 0::bigint, 'e os vínculos');

select * from finish();
rollback;
