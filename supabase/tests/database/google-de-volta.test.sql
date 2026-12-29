-- Google de volta para o app: gravação condicional do que veio de lá, escolha de conflito e
-- quem pode chamar o quê.
begin;
create extension if not exists pgtap with schema extensions;

select plan(26);

insert into auth.users (id, instance_id, aud, role, email)
values
  ('a0000000-0000-4000-8000-00000000000a', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'ana@exemplo.test'),
  ('b0000000-0000-4000-8000-00000000000b', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'bia@exemplo.test');
insert into public.workspaces (id, user_id, name) values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-00000000000a', 'Pessoal da Ana');
select public.gcal_save_account('a0000000-0000-4000-8000-00000000000a', 'ana@gmail.test', 'tok',
  array['https://www.googleapis.com/auth/calendar.events'], 'fam');

insert into public.events (id, user_id, workspace_id, title, starts_at, ends_at, recurrence) values
  ('e0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-00000000000a',
   'aaaaaaaa-0000-4000-8000-000000000001', 'Reunião', now() + interval '1 day',
   now() + interval '1 day 1 hour', 'FREQ=WEEKLY');
insert into public.tasks (id, user_id, workspace_id, title, due_at, has_time, calendar) values
  ('70000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-00000000000a',
   'aaaaaaaa-0000-4000-8000-000000000001', 'Ligar', now() + interval '1 day', true, 'on');

create function pg_temp.link() returns public.calendar_links language sql as $$
  select * from public.calendar_links where source_id = 'e0000000-0000-4000-8000-000000000001';
$$;
create function pg_temp.event() returns public.events language sql as $$
  select * from public.events where id = 'e0000000-0000-4000-8000-000000000001';
$$;
-- O que a função manda quando os dois lados combinam; p_conflict entra quando sobrou disputa.
create function pg_temp.synced(p_conflict jsonb default null) returns jsonb language sql as $$
  select jsonb_build_object(
    'outcome', 'synced', 'google_calendar_id', 'fam', 'google_event_id', 'pose1',
    'mirror', '{"app": {"title": "Reunião", "location": ""}, "google": {"title": "Reunião", "location": ""}, "updated": "u1"}'::jsonb,
    'conflict', p_conflict, 'detached_days', '["2027-01-05"]'::jsonb);
$$;

select is((pg_temp.link()).status, 'pending', 'o evento novo entra na fila');

-- Gravação condicional ------------------------------------------------------------

select is(
  public.gcal_apply_remote('a0000000-0000-4000-8000-00000000000a', 'event',
    'e0000000-0000-4000-8000-000000000001', (pg_temp.link()).updated_at,
    (pg_temp.event()).updated_at - interval '1 second', '{"title": "Do Google"}', pg_temp.synced()),
  false, 'o item mudou desde a leitura: recusa');
select is(
  public.gcal_apply_remote('a0000000-0000-4000-8000-00000000000a', 'event',
    'e0000000-0000-4000-8000-000000000001', (pg_temp.link()).updated_at - interval '1 second',
    (pg_temp.event()).updated_at, '{"title": "Do Google"}', pg_temp.synced()),
  false, 'o vínculo mudou desde a leitura: recusa');
select is((pg_temp.event()).title, 'Reunião', 'e nada foi gravado');

select is(
  public.gcal_apply_remote('a0000000-0000-4000-8000-00000000000a', 'event',
    'e0000000-0000-4000-8000-000000000001', (pg_temp.link()).updated_at, (pg_temp.event()).updated_at,
    '{"title": "Do Google", "all_day": true, "starts_on": "2026-12-29", "ends_on": "2026-12-30",
      "starts_at": null, "ends_at": null, "recurrence_until": "2027-06-30",
      "recurrence_skip": ["2027-01-05", "2027-01-12"]}', pg_temp.synced()),
  true, 'grava o que veio do Google');
select results_eq(
  $$ select title, all_day, starts_at, ends_on, recurrence, recurrence_until, recurrence_skip
       from pg_temp.event() $$,
  $$ values ('Do Google', true, null::timestamptz, date '2026-12-30', 'FREQ=WEEKLY', date '2027-06-30',
             array[date '2027-01-05', date '2027-01-12']) $$,
  'só as colunas que vieram mudam');
select is((pg_temp.link()).status, 'synced', 'sem voltar para a fila');
select is((pg_temp.link()).mirror ->> 'updated', 'u1', 'o retrato fica guardado');
select is((pg_temp.link()).detached_days, array[date '2027-01-05'], 'os dias do Google também');

select is(
  (select public.gcal_apply_remote(user_id, 'task', source_id, updated_at,
     (select updated_at from public.tasks where id = source_id),
     '{"due_at": "2027-01-10T12:00:00Z", "has_time": true}', pg_temp.synced())
     from public.calendar_links where source_type = 'task' and user_id = 'a0000000-0000-4000-8000-00000000000a'),
  true, 'a tarefa também recebe');
select is((select due_at from public.tasks where id = '70000000-0000-4000-8000-000000000001'),
  timestamptz '2027-01-10T12:00:00Z', 'com o prazo novo');

-- Busca ---------------------------------------------------------------------------

select is(public.gcal_pull_targets('a0000000-0000-4000-8000-00000000000a', 60), '[]'::jsonb,
  'conta recém-buscada espera');
select is(public.gcal_pull_targets('a0000000-0000-4000-8000-00000000000a', 0) #> '{0,calendars}',
  '["fam"]'::jsonb, 'devolve as agendas com itens do app');
select public.gcal_mark_pulled('a0000000-0000-4000-8000-00000000000a', now() + interval '1 minute');
select is(public.gcal_pull_targets('a0000000-0000-4000-8000-00000000000a', 0), '[]'::jsonb,
  'marcar a busca adianta o ponto');
select is(
  (select count(*)::int from public.gcal_links_by_event('a0000000-0000-4000-8000-00000000000a', array['pose1', 'outro'])),
  2, 'acha os vínculos pelo id do Google');
select is(public.gcal_detached_days('b0000000-0000-4000-8000-00000000000b'), '{}'::jsonb,
  'os dias são só do dono');

-- Conflito ------------------------------------------------------------------------

create function pg_temp.dispute(p_google jsonb) returns boolean language sql as $$
  select public.gcal_finish_link('a0000000-0000-4000-8000-00000000000a', 'event',
    'e0000000-0000-4000-8000-000000000001', (pg_temp.link()).updated_at,
    pg_temp.synced(jsonb_build_object('at', now(), 'fields', jsonb_build_object('title', jsonb_build_object(
      'app', '{"title": "No app"}'::jsonb, 'google', p_google,
      'seen', '{"app": "No app", "google": "No Google"}'::jsonb)))));
$$;
select pg_temp.dispute('{"title": "No Google"}');

set local role authenticated;
set local request.jwt.claims to '{"sub": "b0000000-0000-4000-8000-00000000000b", "role": "authenticated"}';
select is(public.resolve_calendar_conflict('event', 'e0000000-0000-4000-8000-000000000001', 'app'), false,
  'outra pessoa não resolve o conflito');
select throws_ok(
  $$ select public.gcal_detached_days('a0000000-0000-4000-8000-00000000000a') $$, '42501', null,
  'as funções do servidor são fechadas para o app');

set local request.jwt.claims to '{"sub": "a0000000-0000-4000-8000-00000000000a", "role": "authenticated"}';
select throws_ok(
  $$ select public.resolve_calendar_conflict('event', 'e0000000-0000-4000-8000-000000000001', 'x') $$,
  '22023', null, 'escolha desconhecida é recusada');
select is(public.resolve_calendar_conflict('event', 'e0000000-0000-4000-8000-000000000001', 'google'), true,
  'a dona escolhe o Google');
reset role;
select is((pg_temp.link()).mirror - 'updated',
  '{"app": {"title": "No app", "location": ""}, "google": {"location": ""}}'::jsonb,
  'o retrato faz o Google parecer o único que mudou');
select is(
  (select data - 'source' from public.activity where entity_id = 'e0000000-0000-4000-8000-000000000001'),
  '{"choice": "theirs", "kept": {"title": "No Google"}, "discarded": {"title": "No app"}}'::jsonb,
  'a versão descartada fica no histórico');
select results_eq($$ select status, conflict from pg_temp.link() $$,
  $$ values ('pending', null::jsonb) $$, 'e o item volta para a fila');

select pg_temp.dispute(null);
set local role authenticated;
select throws_ok(
  $$ select public.resolve_calendar_conflict('event', 'e0000000-0000-4000-8000-000000000001', 'google') $$,
  '22023', null, 'não dá para escolher o que o app não sabe representar');
select public.resolve_calendar_conflict('event', 'e0000000-0000-4000-8000-000000000001', 'app');
select is(public.resolve_calendar_conflict('event', 'e0000000-0000-4000-8000-000000000001', 'app'), false,
  'resolvido uma vez, não resolve de novo');
reset role;
select is((pg_temp.link()).mirror - 'updated',
  '{"app": {"location": ""}, "google": {"title": "No Google", "location": ""}}'::jsonb,
  'escolher o app faz ele parecer o único que mudou');

select * from finish();
rollback;
