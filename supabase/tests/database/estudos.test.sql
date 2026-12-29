-- Estudos: RLS, formato das aulas, vínculos com evento, tarefa e nota, e a trava do espaço.
begin;
create extension if not exists pgtap with schema extensions;

select plan(25);

insert into auth.users (id, instance_id, aud, role, email)
values
  ('a0000000-0000-4000-8000-00000000000a', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'ana@exemplo.test'),
  ('b0000000-0000-4000-8000-00000000000b', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'bia@exemplo.test');

insert into public.workspaces (id, user_id, name) values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-00000000000a', 'Estudos da Ana'),
  ('bbbbbbbb-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-00000000000b', 'Estudos da Bia');

set local role authenticated;
set local request.jwt.claims to '{"sub": "a0000000-0000-4000-8000-00000000000a", "role": "authenticated"}';

-- Cursos e aulas --------------------------------------------------------------------

select lives_ok(
  $$ insert into public.study_courses (id, workspace_id, name, kind, art, lessons)
     values ('aaaaaaaa-5555-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000001', 'Lógica', 'online', 'blocos',
             '[{"id":"11111111-1111-4111-8111-111111111111","module":"Repetição","title":"O laço while","done_at":"2026-12-20T10:00:00Z","prior":true},
               {"id":"22222222-2222-4222-8222-222222222222","module":"","title":"O laço for","done_at":null}]') $$,
  'cria curso com aulas no próprio espaço'
);
select lives_ok(
  $$ insert into public.study_courses (id, workspace_id, name)
     values ('aaaaaaaa-5555-4000-8000-000000000002', 'aaaaaaaa-0000-4000-8000-000000000001', 'Sem lista ainda') $$,
  'curso pode começar sem aulas'
);
select throws_ok(
  $$ insert into public.study_courses (workspace_id, name) values ('bbbbbbbb-0000-4000-8000-000000000001', 'Intruso') $$,
  '23503', null, 'não cria curso no espaço de outra pessoa'
);
select throws_ok(
  $$ insert into public.study_courses (workspace_id, name) values ('aaaaaaaa-0000-4000-8000-000000000001', '  ') $$,
  '23514', null, 'nome vazio é recusado'
);
select throws_ok(
  $$ update public.study_courses set lessons = '{"id":"x"}' $$,
  '23514', null, 'aulas precisam ser uma lista'
);
select throws_ok(
  $$ update public.study_courses set lessons = '[{"id":"11111111-1111-4111-8111-111111111111","module":"","title":" ","done_at":null}]' $$,
  '23514', null, 'aula sem título é recusada'
);
select throws_ok(
  $$ update public.study_courses set lessons = '[{"id":"11111111-1111-4111-8111-111111111111","module":"","title":"A"}]' $$,
  '23514', null, 'aula sem done_at é recusada'
);
select throws_ok(
  $$ update public.study_courses set lessons = '[{"id":"1","module":"","title":"A","done_at":null}]' $$,
  '23514', null, 'id da aula precisa ser um uuid'
);
select throws_ok(
  $$ update public.study_courses set lessons = jsonb_build_array(jsonb_build_object(
       'id', '11111111-1111-4111-8111-111111111111', 'module', '', 'title', repeat('a', 201), 'done_at', null)) $$,
  '23514', null, 'título da aula tem limite de tamanho'
);
select throws_ok(
  $$ update public.study_courses set art = 'foguete' $$,
  '23514', null, 'só as figuras do app'
);

-- Tempo estudado --------------------------------------------------------------------

select lives_ok(
  $$ insert into public.study_sessions (id, course_id, lesson_id, started_at)
     values ('aaaaaaaa-6666-4000-8000-000000000001', 'aaaaaaaa-5555-4000-8000-000000000001',
             '22222222-2222-4222-8222-222222222222', '2026-12-22 19:00Z') $$,
  'começa a estudar uma aula'
);
select throws_ok(
  $$ update public.study_sessions set finished_at = '2026-12-22 18:00Z' $$,
  '23514', null, 'o fim não vem antes do início'
);
select throws_ok(
  $$ update public.study_sessions set paused_ms = -1 $$,
  '23514', null, 'pausa negativa é recusada'
);
select lives_ok(
  $$ update public.study_sessions set finished_at = '2026-12-22 19:40Z', completed = true, paused_ms = 60000 $$,
  'encerra com a pausa descontada'
);

-- Bloco, prova e dúvida ---------------------------------------------------------------

select lives_ok(
  $$ insert into public.events (workspace_id, title, starts_at, ends_at, course_id)
     values ('aaaaaaaa-0000-4000-8000-000000000001', 'Estudar Lógica', '2026-12-23 22:00Z', '2026-12-23 23:00Z',
             'aaaaaaaa-5555-4000-8000-000000000001') $$,
  'bloco de estudo é um evento ligado ao curso'
);
select lives_ok(
  $$ insert into public.tasks (workspace_id, title, due_at, course_id)
     values ('aaaaaaaa-0000-4000-8000-000000000001', 'Prova', '2027-01-12T00:00:00Z',
             'aaaaaaaa-5555-4000-8000-000000000001') $$,
  'prova é uma tarefa ligada ao curso'
);
insert into public.notes (id, workspace_id, title)
values ('aaaaaaaa-7777-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000001', 'Dúvida');
select lives_ok(
  $$ select public.sync_note_links('aaaaaaaa-7777-4000-8000-000000000001',
       '[{"type":"course","id":"aaaaaaaa-5555-4000-8000-000000000001"}]') $$,
  'a nota cita o curso'
);
select is(
  (select target_id from public.entity_links where target_type = 'course'),
  'aaaaaaaa-5555-4000-8000-000000000001'::uuid, 'e o vínculo fica guardado'
);

-- Trava do espaço -----------------------------------------------------------------------

update public.tasks set deleted_at = now();
update public.notes set deleted_at = now();
select throws_ok(
  $$ update public.workspaces set deleted_at = now() where id = 'aaaaaaaa-0000-4000-8000-000000000001' $$,
  'P0001', null, 'espaço com curso não vai para a lixeira'
);
update public.study_courses set archived_at = now();
select lives_ok(
  $$ update public.workspaces set deleted_at = now() where id = 'aaaaaaaa-0000-4000-8000-000000000001' $$,
  'com os cursos arquivados, vai'
);

-- Outra pessoa ------------------------------------------------------------------------------

set local request.jwt.claims to '{"sub": "b0000000-0000-4000-8000-00000000000b", "role": "authenticated"}';
select is((select count(*)::int from public.study_courses), 0, 'a outra pessoa não vê os cursos');
select is((select count(*)::int from public.study_sessions), 0, 'nem o tempo estudado');
select throws_ok(
  $$ insert into public.study_sessions (course_id) values ('aaaaaaaa-5555-4000-8000-000000000001') $$,
  '23503', null, 'não registra tempo no curso de outra pessoa'
);
select throws_ok(
  $$ insert into public.events (workspace_id, title, starts_at, ends_at, course_id)
     values ('bbbbbbbb-0000-4000-8000-000000000001', 'Alheio', now(), now() + interval '1 hour',
             'aaaaaaaa-5555-4000-8000-000000000001') $$,
  '23503', null, 'não liga evento ao curso de outra pessoa'
);

set local role anon;
select throws_ok('select * from public.study_courses', '42501', null, 'sem sessão não há acesso');

select * from finish();
rollback;
