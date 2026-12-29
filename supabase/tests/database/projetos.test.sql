-- Projetos e marcos: RLS, chaves do mesmo dono, vínculo com tarefas e arquivamento.
begin;
create extension if not exists pgtap with schema extensions;

select plan(16);

insert into auth.users (id, instance_id, aud, role, email)
values
  ('a0000000-0000-4000-8000-00000000000a', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'ana@exemplo.test'),
  ('b0000000-0000-4000-8000-00000000000b', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'bia@exemplo.test');

insert into public.workspaces (id, user_id, name) values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-00000000000a', 'Projetos da Ana'),
  ('aaaaaaaa-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-00000000000a', 'Trabalho da Ana'),
  ('bbbbbbbb-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-00000000000b', 'Pessoal da Bia');

insert into public.projects (id, user_id, workspace_id, name) values
  ('bbbbbbbb-2222-4000-8000-000000000001', 'b0000000-0000-4000-8000-00000000000b', 'bbbbbbbb-0000-4000-8000-000000000001', 'Projeto da Bia');

set local role authenticated;
set local request.jwt.claims to '{"sub": "a0000000-0000-4000-8000-00000000000a", "role": "authenticated"}';

select lives_ok(
  $$ insert into public.projects (id, workspace_id, name, stack, links, wip_limit)
     values ('aaaaaaaa-2222-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000001', 'Personal OS',
             '{React,Supabase}', '[{"label":"Repositório","url":"https://exemplo.test"}]', 4) $$,
  'cria projeto no próprio espaço'
);
select is((select status from public.projects where name = 'Personal OS'), 'active', 'status começa em active');
select is((select count(*)::int from public.projects), 1, 'não vê projetos de outra pessoa');

select throws_ok(
  $$ insert into public.projects (workspace_id, name) values ('bbbbbbbb-0000-4000-8000-000000000001', 'Intruso') $$,
  '23503', null, 'não cria projeto no espaço de outra pessoa'
);
select throws_ok(
  $$ insert into public.projects (workspace_id, name, wip_limit) values ('aaaaaaaa-0000-4000-8000-000000000001', 'X', 0) $$,
  '23514', null, 'limite de andamento precisa ser de 1 a 99'
);

select lives_ok(
  $$ insert into public.milestones (id, project_id, name, due_on)
     values ('aaaaaaaa-3333-4000-8000-000000000001', 'aaaaaaaa-2222-4000-8000-000000000001', 'Design system', '2026-12-22') $$,
  'cria marco no próprio projeto'
);
select throws_ok(
  $$ insert into public.milestones (project_id, name) values ('bbbbbbbb-2222-4000-8000-000000000001', 'Intruso') $$,
  '23503', null, 'não cria marco no projeto de outra pessoa'
);

select lives_ok(
  $$ insert into public.tasks (id, workspace_id, project_id, milestone_id, title)
     values ('aaaaaaaa-1111-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000001',
             'aaaaaaaa-2222-4000-8000-000000000001', 'aaaaaaaa-3333-4000-8000-000000000001', 'Tokens de cor') $$,
  'tarefa ligada a projeto e marco'
);
select throws_ok(
  $$ insert into public.tasks (workspace_id, project_id, title)
     values ('aaaaaaaa-0000-4000-8000-000000000002', 'aaaaaaaa-2222-4000-8000-000000000001', 'Fora do espaço') $$,
  '23503', null, 'tarefa de projeto fica no espaço do projeto'
);
select throws_ok(
  $$ insert into public.tasks (workspace_id, project_id, title)
     values ('bbbbbbbb-0000-4000-8000-000000000001', 'bbbbbbbb-2222-4000-8000-000000000001', 'Intrusa') $$,
  '23503', null, 'não liga tarefa a projeto de outra pessoa'
);

insert into public.projects (id, workspace_id, name)
values ('aaaaaaaa-2222-4000-8000-000000000002', 'aaaaaaaa-0000-4000-8000-000000000001', 'Outro projeto');
select throws_ok(
  $$ update public.tasks set project_id = 'aaaaaaaa-2222-4000-8000-000000000002'
      where id = 'aaaaaaaa-1111-4000-8000-000000000001' $$,
  '23503', null, 'marco precisa ser do mesmo projeto da tarefa'
);

-- Mudar o espaço do projeto leva as tarefas junto.
update public.projects set workspace_id = 'aaaaaaaa-0000-4000-8000-000000000002'
 where id = 'aaaaaaaa-2222-4000-8000-000000000001';
select is(
  (select workspace_id::text from public.tasks where id = 'aaaaaaaa-1111-4000-8000-000000000001'),
  'aaaaaaaa-0000-4000-8000-000000000002',
  'tarefas acompanham o espaço do projeto'
);

-- Espaço com projeto ativo não vai para a lixeira; arquivado libera.
update public.tasks set status = 'done', completed_at = now();
select throws_ok(
  $$ update public.workspaces set deleted_at = now() where id = 'aaaaaaaa-0000-4000-8000-000000000002' $$,
  'P0001', 'espaço com itens ativos', 'espaço com projeto ativo não vai para a lixeira'
);
update public.projects set archived_at = now() where id = 'aaaaaaaa-2222-4000-8000-000000000001';
select lives_ok(
  $$ update public.workspaces set deleted_at = now() where id = 'aaaaaaaa-0000-4000-8000-000000000002' $$,
  'com o projeto arquivado, o espaço pode ir para a lixeira'
);
select is(
  (select count(*)::int from public.tasks where project_id = 'aaaaaaaa-2222-4000-8000-000000000001'),
  1, 'arquivar não apaga as tarefas do projeto'
);

set local role anon;
select throws_ok($$ select * from public.projects $$, '42501', null, 'anônimo não lê projetos');

select * from finish();
rollback;
