-- Hábitos e metas: RLS, formatos, trava do espaço e a hora do lembrete.
begin;
create extension if not exists pgtap with schema extensions;

select plan(37);

insert into auth.users (id, instance_id, aud, role, email) values
  ('a0000000-0000-4000-8000-00000000000a', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'ana@exemplo.test'),
  ('b0000000-0000-4000-8000-00000000000b', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'bia@exemplo.test');
insert into public.workspaces (id, user_id, name) values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-00000000000a', 'Pessoal da Ana'),
  ('aaaaaaaa-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-00000000000a', 'Só com meta'),
  ('bbbbbbbb-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-00000000000b', 'Pessoal da Bia');

-- "Hoje" no fuso do perfil; a hora do aviso fica sempre dali a pouco ou já passou.
create function pg_temp.today() returns date language sql as
  $$ select (now() at time zone 'America/Sao_Paulo')::date $$;
create function pg_temp.fires_on(p_id uuid) returns int language sql as
  $$ select (fire_at at time zone 'America/Sao_Paulo')::date - pg_temp.today()
       from private.reminders where source_type = 'habit' and source_id = p_id $$;
create function pg_temp.dow(p_plus int) returns text language sql as
  $$ select extract(dow from pg_temp.today() + p_plus)::int::text $$;

set local role authenticated;
set local request.jwt.claims to '{"sub": "a0000000-0000-4000-8000-00000000000a", "role": "authenticated"}';

select lives_ok(
  $$ insert into public.habits (id, workspace_id, name, starts_on) values
     ('aaaaaaaa-5555-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000001', 'Ler', pg_temp.today() - 30) $$,
  'cria hábito no próprio espaço'
);
select throws_ok(
  $$ insert into public.habits (workspace_id, name) values ('bbbbbbbb-0000-4000-8000-000000000001', 'Intruso') $$,
  '23503', null, 'não cria no espaço de outra pessoa'
);
select throws_ok($$ update public.habits set name = '  ' $$, '23514', null, 'nome vazio é recusado');
select throws_ok($$ update public.habits set frequency = 'days:' $$, '23514', null, 'dias precisam de ao menos um dia');
select throws_ok($$ update public.habits set frequency = 'days:7' $$, '23514', null, 'dia da semana vai de 0 a 6');
select throws_ok($$ update public.habits set frequency = 'week:0' $$, '23514', null, 'zero vezes por semana é recusado');
select throws_ok($$ update public.habits set remind_at = '24:00' $$, '23514', null, 'hora inválida é recusada');
select throws_ok($$ update public.habits set pauses = '{"from":"2026-12-20"}' $$, '23514', null, 'pausas são uma lista');
select throws_ok($$ update public.habits set pauses = '[{"from":"2026-12-20"}]' $$, '23514', null, 'pausa sem "to" é recusada');
select throws_ok($$ update public.habits set pauses = '[{"from":"ontem","to":null}]' $$, '23514', null, 'pausa precisa de data');

select lives_ok(
  $$ insert into public.habit_logs (id, habit_id, day) values
     ('aaaaaaaa-6666-4000-8000-000000000001', 'aaaaaaaa-5555-4000-8000-000000000001', pg_temp.today() - 1),
     ('aaaaaaaa-6666-4000-8000-000000000002', 'aaaaaaaa-5555-4000-8000-000000000001', pg_temp.today() - 1) $$,
  'dois aparelhos podem marcar o mesmo dia'
);

-- Metas
select lives_ok(
  $$ insert into public.goals (workspace_id, name, target, source, habit_id, starts_on, ends_on) values
     ('aaaaaaaa-0000-4000-8000-000000000001', 'Ler 200 dias', 200, 'habit', 'aaaaaaaa-5555-4000-8000-000000000001', '2026-01-01', '2026-12-31') $$,
  'meta que conta um hábito'
);
select lives_ok(
  $$ insert into public.goals (workspace_id, name, target, source, starts_on) values
     ('aaaaaaaa-0000-4000-8000-000000000002', 'Treinar 150 vezes', 150, 'workouts', '2026-01-01') $$,
  'meta que conta treinos, sem data final'
);
select throws_ok(
  $$ insert into public.goals (workspace_id, name, target, source, starts_on) values
     ('aaaaaaaa-0000-4000-8000-000000000001', 'Sem fonte', 10, 'project', '2026-01-01') $$,
  '23514', null, 'meta de projeto precisa do projeto'
);
select throws_ok(
  $$ insert into public.goals (workspace_id, name, target, source, habit_id, starts_on) values
     ('aaaaaaaa-0000-4000-8000-000000000001', 'Trocada', 10, 'workouts', 'aaaaaaaa-5555-4000-8000-000000000001', '2026-01-01') $$,
  '23514', null, 'meta de treinos não aponta para hábito'
);
select throws_ok($$ update public.goals set target = 0 $$, '23514', null, 'alvo zero é recusado');
select throws_ok($$ update public.goals set ends_on = '2025-12-31' $$, '23514', null, 'o fim não vem antes do início');

select throws_ok(
  $$ update public.workspaces set deleted_at = now() where id = 'aaaaaaaa-0000-4000-8000-000000000001' $$,
  'P0001', null, 'espaço com hábito não vai para a lixeira'
);
select throws_ok(
  $$ update public.workspaces set deleted_at = now() where id = 'aaaaaaaa-0000-4000-8000-000000000002' $$,
  'P0001', null, 'nem espaço com meta'
);

-- Outra pessoa e sem sessão
set local request.jwt.claims to '{"sub": "b0000000-0000-4000-8000-00000000000b", "role": "authenticated"}';
select is(
  (select count(*)::int from public.habits) + (select count(*)::int from public.habit_logs) + (select count(*)::int from public.goals),
  0, 'a outra pessoa não vê nada'
);
select throws_ok(
  $$ insert into public.habit_logs (habit_id, day) values ('aaaaaaaa-5555-4000-8000-000000000001', '2026-12-22') $$,
  '23503', null, 'não marca o hábito de outra pessoa'
);
select throws_ok(
  $$ insert into public.goals (workspace_id, name, target, source, habit_id, starts_on) values
     ('bbbbbbbb-0000-4000-8000-000000000001', 'Alheia', 10, 'habit', 'aaaaaaaa-5555-4000-8000-000000000001', '2026-01-01') $$,
  '23503', null, 'nem conta o hábito dela numa meta'
);
set local role anon;
select throws_ok('select * from public.habits', '42501', null, 'sem sessão não há acesso');

-- Lembrete: 23:59 ainda vem hoje (o teste não roda no último minuto do dia).
set local role authenticated;
set local request.jwt.claims to '{"sub": "a0000000-0000-4000-8000-00000000000a", "role": "authenticated"}';
reset role;
select is(pg_temp.fires_on('aaaaaaaa-5555-4000-8000-000000000001'), null, 'sem hora, não há lembrete');

set local role authenticated;
update public.habits set remind_at = '23:59';
reset role;
select is(pg_temp.fires_on('aaaaaaaa-5555-4000-8000-000000000001'), 0, 'todo dia: avisa hoje');

set local role authenticated;
insert into public.habit_logs (id, habit_id, day) values
  ('aaaaaaaa-6666-4000-8000-000000000003', 'aaaaaaaa-5555-4000-8000-000000000001', pg_temp.today());
reset role;
select is(pg_temp.fires_on('aaaaaaaa-5555-4000-8000-000000000001'), 1, 'dia marcado: o aviso passa para amanhã');

set local role authenticated;
update public.habit_logs set deleted_at = now() where id = 'aaaaaaaa-6666-4000-8000-000000000003';
reset role;
select is(pg_temp.fires_on('aaaaaaaa-5555-4000-8000-000000000001'), 0, 'desmarcar devolve o aviso de hoje');

set local role authenticated;
update public.habits set frequency = 'days:' || pg_temp.dow(3);
reset role;
select is(pg_temp.fires_on('aaaaaaaa-5555-4000-8000-000000000001'), 3, 'dias escolhidos: espera o próximo');

-- A semana começa hoje: ontem fica na semana passada e não conta.
update public.profiles set week_start = pg_temp.dow(0)::int where id = 'a0000000-0000-4000-8000-00000000000a';
set local role authenticated;
update public.habits set frequency = 'week:1';
reset role;
select is(pg_temp.fires_on('aaaaaaaa-5555-4000-8000-000000000001'), 0, 'por semana: ainda falta nesta');
update public.profiles set week_start = pg_temp.dow(-1)::int where id = 'a0000000-0000-4000-8000-00000000000a';
select is(pg_temp.fires_on('aaaaaaaa-5555-4000-8000-000000000001'), 6, 'semana cumprida: só avisa na próxima, e mudar o início da semana recalcula');

set local role authenticated;
update public.habits set frequency = 'daily', pauses = jsonb_build_array(jsonb_build_object('from', pg_temp.today()::text, 'to', null));
reset role;
select is(pg_temp.fires_on('aaaaaaaa-5555-4000-8000-000000000001'), null, 'pausado não avisa');
set local role authenticated;
update public.habits set pauses = jsonb_build_array(jsonb_build_object('from', (pg_temp.today() - 3)::text, 'to', (pg_temp.today() - 1)::text));
reset role;
select is(pg_temp.fires_on('aaaaaaaa-5555-4000-8000-000000000001'), 0, 'pausa encerrada: volta a avisar');

-- Hábito que vem de Treinos
set local role authenticated;
update public.habits set source = 'workouts';
insert into public.workouts (id, workspace_id, name) values
  ('aaaaaaaa-3333-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000001', 'Ficha');
insert into public.workout_sessions (id, workspace_id, workout_id, name, started_at) values
  ('aaaaaaaa-4444-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000001', 'aaaaaaaa-3333-4000-8000-000000000001', 'Ficha', now());
reset role;
select is(pg_temp.fires_on('aaaaaaaa-5555-4000-8000-000000000001'), 0, 'treino em andamento ainda não conta');
set local role authenticated;
update public.workout_sessions set finished_at = now();
reset role;
select is(pg_temp.fires_on('aaaaaaaa-5555-4000-8000-000000000001'), 1, 'treino terminado marca o dia');

-- Envio e próxima vez
update private.reminders set fire_at = now() - interval '10 minutes', sent_at = null where source_id = 'aaaaaaaa-5555-4000-8000-000000000001';
set local role service_role;
select is(
  (select jsonb_agg(jsonb_build_array(r ->> 'source_type', r ->> 'title', r ->> 'timed')) from jsonb_array_elements(public.reminders_claim()) r),
  '[["habit", "Ler", "true"]]'::jsonb, 'a reserva entrega o hábito com o nome'
);
reset role;
update private.reminders set sent_at = now() - interval '6 minutes' where source_id = 'aaaaaaaa-5555-4000-8000-000000000001';
select private.reminders_rearm();
select is(pg_temp.fires_on('aaaaaaaa-5555-4000-8000-000000000001'), 1, 'depois de avisar, arma o próximo dia');

set local role authenticated;
update public.habits set deleted_at = now();
reset role;
select is(pg_temp.fires_on('aaaaaaaa-5555-4000-8000-000000000001'), null, 'apagar o hábito cancela o aviso');

select * from finish();
rollback;
