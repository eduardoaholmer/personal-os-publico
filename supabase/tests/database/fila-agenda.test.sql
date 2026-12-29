-- Fila do Google Agenda: o gatilho marca pending e removing nos casos certos.
begin;
create extension if not exists pgtap with schema extensions;

select plan(16);

insert into auth.users (id, instance_id, aud, role, email)
values
  ('a0000000-0000-4000-8000-00000000000a', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'ana@exemplo.test'),
  ('b0000000-0000-4000-8000-00000000000b', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'bia@exemplo.test');

insert into public.workspaces (id, user_id, name) values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-00000000000a', 'Pessoal da Ana'),
  ('bbbbbbbb-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-00000000000b', 'Pessoal da Bia');

-- O seed cria o endereço no local; aqui garante para o teste rodar em qualquer banco.
do $$
begin
  if not exists (select 1 from vault.secrets where name = 'calendar_sync_url') then
    perform vault.create_secret('http://127.0.0.1:9/functions/v1/calendar-sync', 'calendar_sync_url');
  end if;
end;
$$;

-- Ana conectou o Google; Bia não.
insert into private.google_accounts (user_id, google_email, refresh_token_secret_id)
values ('a0000000-0000-4000-8000-00000000000a', 'ana@gmail.test',
        vault.create_secret('token-de-teste', 'gcal_refresh_teste_ana'));

select is(
  (select count(*) from cron.job where jobname = 'gcal-retry'),
  1::bigint,
  'nova tentativa agendada a cada 10 minutos'
);

set local role authenticated;
set local request.jwt.claims to '{"sub": "a0000000-0000-4000-8000-00000000000a", "role": "authenticated"}';

insert into public.tasks (id, workspace_id, title, due_at, has_time)
values ('aaaaaaaa-1111-4000-8000-0000000000a1', 'aaaaaaaa-0000-4000-8000-000000000001', 'Reunião',
        now() + interval '1 day', true);

select is(
  (select count(*) from public.calendar_links),
  0::bigint,
  'tarefa com horário fica fora da agenda com a chave desligada'
);

update public.tasks set calendar = 'on' where id = 'aaaaaaaa-1111-4000-8000-0000000000a1';
select is(
  (select status from public.calendar_links where source_id = 'aaaaaaaa-1111-4000-8000-0000000000a1'),
  'pending',
  '"Pôr na agenda" marca pending'
);

update public.tasks set calendar = 'off' where id = 'aaaaaaaa-1111-4000-8000-0000000000a1';
select is(
  (select status from public.calendar_links where source_id = 'aaaaaaaa-1111-4000-8000-0000000000a1'),
  'removing',
  '"Tirar da agenda" marca removing'
);

reset role;
update public.calendar_links set status = 'gone' where source_id = 'aaaaaaaa-1111-4000-8000-0000000000a1';
set local role authenticated;

update public.tasks set calendar = 'on' where id = 'aaaaaaaa-1111-4000-8000-0000000000a1';
select is(
  (select status from public.calendar_links where source_id = 'aaaaaaaa-1111-4000-8000-0000000000a1'),
  'gone',
  'apagado no Google não volta sozinho'
);

insert into public.tasks (id, workspace_id, title, due_at, has_time, calendar)
values ('aaaaaaaa-1111-4000-8000-0000000000a2', 'aaaaaaaa-0000-4000-8000-000000000001', 'Sem hora',
        date_trunc('day', now() + interval '1 day'), false, 'on');
select is(
  (select count(*) from public.calendar_links where source_id = 'aaaaaaaa-1111-4000-8000-0000000000a2'),
  0::bigint,
  'tarefa sem horário não vai para a agenda'
);

insert into public.events (id, workspace_id, title, starts_at, ends_at)
values ('aaaaaaaa-2222-4000-8000-0000000000e1', 'aaaaaaaa-0000-4000-8000-000000000001', 'Dentista',
        now() + interval '2 days', now() + interval '2 days 1 hour');
select is(
  (select status from public.calendar_links where source_id = 'aaaaaaaa-2222-4000-8000-0000000000e1'),
  'pending',
  'evento do app entra na fila'
);

update public.events set deleted_at = now() where id = 'aaaaaaaa-2222-4000-8000-0000000000e1';
select is(
  (select status from public.calendar_links where source_id = 'aaaaaaaa-2222-4000-8000-0000000000e1'),
  'removing',
  'evento na lixeira sai da agenda'
);

insert into public.tasks (id, workspace_id, title, due_at, has_time, calendar)
values ('aaaaaaaa-1111-4000-8000-0000000000a3', 'aaaaaaaa-0000-4000-8000-000000000001', 'Consulta',
        now() + interval '3 days', true, 'on');
reset role;
update public.calendar_links set status = 'synced' where source_id = 'aaaaaaaa-1111-4000-8000-0000000000a3';
set local role authenticated;
update public.tasks set notes = 'levar exames' where id = 'aaaaaaaa-1111-4000-8000-0000000000a3';
select is(
  (select status from public.calendar_links where source_id = 'aaaaaaaa-1111-4000-8000-0000000000a3'),
  'synced',
  'mudar só as notas internas não gera envio'
);

insert into public.tasks (id, workspace_id, title, due_at, has_time)
values ('aaaaaaaa-1111-4000-8000-0000000000a4', 'aaaaaaaa-0000-4000-8000-000000000001', 'Treino',
        now() + interval '1 day', true);
select is(
  (select count(*) from public.calendar_links where source_id = 'aaaaaaaa-1111-4000-8000-0000000000a4'),
  0::bigint,
  'sem a chave, a tarefa com horário fica fora'
);

select public.merge_profile_preferences('{"gcal_tasks_default": true}'::jsonb);
select is(
  (select status from public.calendar_links where source_id = 'aaaaaaaa-1111-4000-8000-0000000000a4'),
  'pending',
  'ligar a chave enfileira as tarefas com horário'
);

delete from public.tasks where id = 'aaaaaaaa-1111-4000-8000-0000000000a3';
select is(
  (select status from public.calendar_links where source_id = 'aaaaaaaa-1111-4000-8000-0000000000a3'),
  'removing',
  'apagar de vez tira da agenda'
);

set local request.jwt.claims to '{"sub": "b0000000-0000-4000-8000-00000000000b", "role": "authenticated"}';

insert into public.events (workspace_id, title, starts_at, ends_at)
values ('bbbbbbbb-0000-4000-8000-000000000001', 'Aula', now() + interval '1 day', now() + interval '1 day 1 hour');
select is(
  (select count(*) from public.calendar_links),
  0::bigint,
  'conta sem Google não enfileira nada'
);
select throws_ok(
  $$ select * from private.google_accounts $$,
  '42501',
  null,
  'o app não lê a conta Google'
);
select throws_ok(
  $$ select private.gcal_connected('a0000000-0000-4000-8000-00000000000a') $$,
  '42501',
  null,
  'o app não chama as regras internas'
);

reset role;
select ok(
  (select count(*) from net.http_request_queue
    where convert_from(body, 'utf8') like '%aaaaaaaa-1111-4000-8000-0000000000a1%') > 0,
  'o gatilho chamou a função calendar-sync'
);

select * from finish();
rollback;
