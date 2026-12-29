-- Ideias: RLS, etapas, o vínculo com o que virou e a trava do espaço.
begin;
create extension if not exists pgtap with schema extensions;

select plan(22);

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
  $$ insert into public.ideas (id, workspace_id, title)
     values ('aaaaaaaa-8888-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000001', 'Clube de leitura') $$,
  'uma linha basta'
);
select is(
  (select stage from public.ideas), 'captured', 'entra na etapa Capturada'
);
select throws_ok(
  $$ insert into public.ideas (workspace_id, title) values ('bbbbbbbb-0000-4000-8000-000000000001', 'Intrusa') $$,
  '23503', null, 'não cria ideia no espaço de outra pessoa'
);
select throws_ok(
  $$ insert into public.ideas (workspace_id, title) values ('aaaaaaaa-0000-4000-8000-000000000001', '  ') $$,
  '23514', null, 'título vazio é recusado'
);
select throws_ok(
  $$ update public.ideas set stage = 'done' $$,
  '23514', null, 'só as três etapas'
);
select is(
  (select for_whom || to_find_out || first_step from public.ideas), '', 'nasce com as três perguntas em branco'
);
select lives_ok(
  $$ update public.ideas set for_whom = 'Os vizinhos', to_find_out = 'Quem topa', first_step = 'Escrever o convite' $$,
  'guarda as três respostas'
);
select throws_ok(
  $$ update public.ideas set to_find_out = repeat('a', 301) $$,
  '23514', null, 'a dúvida cabe no tamanho de uma pergunta de Decisões'
);

-- O conector do Claude responde às perguntas, mas não descarta a ideia.
set local request.jwt.claims to
  '{"sub": "a0000000-0000-4000-8000-00000000000a", "role": "authenticated", "client_id": "claude"}';
select lives_ok(
  $$ update public.ideas set first_step = 'Chamar três pessoas' $$, 'o conector responde uma pergunta'
);
select throws_ok(
  $$ update public.ideas set deleted_at = now() $$, '42501', null, 'o conector não descarta a ideia'
);
set local request.jwt.claims to '{"sub": "a0000000-0000-4000-8000-00000000000a", "role": "authenticated"}';

insert into public.projects (id, workspace_id, name)
values ('aaaaaaaa-2222-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000001', 'Clube de leitura');
insert into public.tasks (id, workspace_id, title)
values ('aaaaaaaa-1111-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000001', 'Chamar o pessoal');

select throws_ok(
  $$ update public.ideas set project_id = 'aaaaaaaa-2222-4000-8000-000000000001' $$,
  '23514', null, 'virar projeto precisa da data'
);
select lives_ok(
  $$ update public.ideas set project_id = 'aaaaaaaa-2222-4000-8000-000000000001', became_at = now() $$,
  'vira projeto e guarda o vínculo'
);
select throws_ok(
  $$ update public.ideas set task_id = 'aaaaaaaa-1111-4000-8000-000000000001' $$,
  '23514', null, 'não vira projeto e tarefa ao mesmo tempo'
);

-- Trava do espaço -----------------------------------------------------------------------

update public.projects set deleted_at = now();
update public.tasks set deleted_at = now();
select lives_ok(
  $$ update public.workspaces set deleted_at = now() where id = 'aaaaaaaa-0000-4000-8000-000000000001' $$,
  'a ideia que já virou projeto não prende o espaço'
);
update public.workspaces set deleted_at = null;
update public.ideas set project_id = null, became_at = null;
select throws_ok(
  $$ update public.workspaces set deleted_at = now() where id = 'aaaaaaaa-0000-4000-8000-000000000001' $$,
  'P0001', null, 'espaço com ideia em aberto não vai para a lixeira'
);
update public.ideas set deleted_at = now();
select lives_ok(
  $$ update public.workspaces set deleted_at = now() where id = 'aaaaaaaa-0000-4000-8000-000000000001' $$,
  'com a ideia descartada, vai'
);

-- Outra pessoa ------------------------------------------------------------------------------

set local request.jwt.claims to '{"sub": "b0000000-0000-4000-8000-00000000000b", "role": "authenticated"}';
select is((select count(*)::int from public.ideas), 0, 'a outra pessoa não vê as ideias');
with changed as (update public.ideas set title = 'Minha' returning 1)
select is((select count(*)::int from changed), 0, 'nem altera');
with gone as (delete from public.ideas returning 1)
select is((select count(*)::int from gone), 0, 'nem apaga');
select throws_ok(
  $$ insert into public.ideas (user_id, workspace_id, title)
     values ('a0000000-0000-4000-8000-00000000000a', 'aaaaaaaa-0000-4000-8000-000000000001', 'Em nome da Ana') $$,
  '42501', null, 'não cria em nome de outra pessoa'
);
select throws_ok(
  $$ insert into public.ideas (workspace_id, title, project_id, became_at)
     values ('bbbbbbbb-0000-4000-8000-000000000001', 'Alheia', 'aaaaaaaa-2222-4000-8000-000000000001', now()) $$,
  '23503', null, 'não liga a ideia ao projeto de outra pessoa'
);

set local role anon;
select throws_ok('select * from public.ideas', '42501', null, 'sem sessão não há acesso');

select * from finish();
rollback;
