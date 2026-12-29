-- Treinos: RLS, formato das listas e a trava do espaço.
begin;
create extension if not exists pgtap with schema extensions;

select plan(17);

insert into auth.users (id, instance_id, aud, role, email)
values
  ('a0000000-0000-4000-8000-00000000000a', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'ana@exemplo.test'),
  ('b0000000-0000-4000-8000-00000000000b', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'bia@exemplo.test');

insert into public.workspaces (id, user_id, name) values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-00000000000a', 'Pessoal da Ana'),
  ('bbbbbbbb-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-00000000000b', 'Pessoal da Bia');

set local role authenticated;
set local request.jwt.claims to '{"sub": "a0000000-0000-4000-8000-00000000000a", "role": "authenticated"}';

select lives_ok(
  $$ insert into public.workouts (id, workspace_id, name, exercises)
     values ('aaaaaaaa-3333-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000001', 'Ficha',
             '[{"id":"e1","name":"Agachamento","muscle":"","sets":3,"reps":10,"kg":42.5,"rest":90}]') $$,
  'cria ficha no próprio espaço'
);
select throws_ok(
  $$ insert into public.workouts (workspace_id, name)
     values ('bbbbbbbb-0000-4000-8000-000000000001', 'Intrusa') $$,
  '23503', null, 'não cria ficha no espaço de outra pessoa'
);
select throws_ok(
  $$ insert into public.workouts (workspace_id, name) values ('aaaaaaaa-0000-4000-8000-000000000001', '  ') $$,
  '23514', null, 'nome vazio é recusado'
);
select throws_ok(
  $$ update public.workouts set exercises = '{"id":"e1"}' $$,
  '23514', null, 'exercícios precisam ser uma lista'
);
select throws_ok(
  $$ update public.workouts set exercises = '[{"id":"e1","name":"Sem séries","muscle":"","reps":10,"kg":0,"rest":0}]' $$,
  '23514', null, 'exercício sem séries é recusado'
);
select throws_ok(
  $$ update public.workouts set exercises = '[{"id":"e1","name":"Texto","muscle":"","sets":"3","reps":10,"kg":0,"rest":0}]' $$,
  '23514', null, 'número em texto é recusado'
);
select throws_ok(
  $$ update public.workouts set exercises = '[{"id":"e1","name":"  ","muscle":"","sets":3,"reps":10,"kg":0,"rest":0}]' $$,
  '23514', null, 'exercício sem nome é recusado'
);
select throws_ok(
  $$ update public.workouts set exercises = jsonb_build_array(jsonb_build_object(
       'id', 'e1', 'name', repeat('a', 121), 'muscle', '', 'sets', 3, 'reps', 10, 'kg', 0, 'rest', 0)) $$,
  '23514', null, 'nome de exercício tem limite de tamanho'
);

select lives_ok(
  $$ insert into public.workout_sessions (id, workspace_id, workout_id, name, plan, entries, started_at)
     select 'aaaaaaaa-4444-4000-8000-000000000001', workspace_id, id, name, exercises,
            '[{"exercise":"e1","name":"Agachamento","n":1,"reps":0,"kg":40,"at":"2026-12-22T10:00:00Z"}]',
            '2026-12-22 10:00Z'
       from public.workouts $$,
  'começa um treino com uma série feita'
);
select throws_ok(
  $$ update public.workout_sessions set entries = '[{"exercise":"e1","name":"A","n":1,"reps":10,"kg":-2,"at":"x"}]' $$,
  '23514', null, 'carga negativa é recusada'
);
select throws_ok(
  $$ update public.workout_sessions set finished_at = '2026-12-22 09:00Z' $$,
  '23514', null, 'o fim não vem antes do início'
);
select lives_ok(
  $$ update public.workout_sessions set finished_at = '2026-12-22 11:00Z' $$,
  'encerra o treino'
);
select throws_ok(
  $$ update public.workspaces set deleted_at = now() where id = 'aaaaaaaa-0000-4000-8000-000000000001' $$,
  'P0001', null, 'espaço com ficha não vai para a lixeira'
);

set local request.jwt.claims to '{"sub": "b0000000-0000-4000-8000-00000000000b", "role": "authenticated"}';
select is((select count(*)::int from public.workouts), 0, 'a outra pessoa não vê as fichas');
select is((select count(*)::int from public.workout_sessions), 0, 'nem os treinos');
select throws_ok(
  $$ insert into public.workout_sessions (workspace_id, workout_id, name)
     values ('bbbbbbbb-0000-4000-8000-000000000001', 'aaaaaaaa-3333-4000-8000-000000000001', 'Alheia') $$,
  '23503', null, 'não registra treino na ficha de outra pessoa'
);

set local role anon;
select throws_ok('select * from public.workouts', '42501', null, 'sem sessão não há acesso');

select * from finish();
rollback;
