-- Tarefas e visualizações salvas: RLS, chaves do mesmo dono e regras de consistência.
begin;
create extension if not exists pgtap with schema extensions;

select plan(20);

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
  $$ insert into public.tasks (id, workspace_id, title, due_at, recurrence)
     values ('aaaaaaaa-1111-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000001', 'Pagar fatura',
             '2026-12-18', 'FREQ=MONTHLY;BYMONTHDAY=18') $$,
  'cria tarefa no próprio espaço'
);
select is((select user_id::text from public.tasks), 'a0000000-0000-4000-8000-00000000000a', 'user_id vem do token');
select is((select status from public.tasks), 'todo', 'status começa em todo');

select throws_ok(
  $$ insert into public.tasks (workspace_id, title) values ('bbbbbbbb-0000-4000-8000-000000000001', 'Intrusa') $$,
  '23503',
  null,
  'não cria tarefa no espaço de outra pessoa'
);
select throws_ok(
  $$ insert into public.tasks (workspace_id, title) values ('aaaaaaaa-0000-4000-8000-000000000001', '   ') $$,
  '23514',
  null,
  'título vazio é recusado'
);
select throws_ok(
  $$ update public.tasks set status = 'done' $$,
  '23514',
  null,
  'concluída sem completed_at é recusada'
);
select lives_ok(
  $$ update public.tasks set status = 'done', completed_at = now() $$,
  'concluir com data funciona'
);
select throws_ok(
  $$ insert into public.tasks (workspace_id, title, has_time) values ('aaaaaaaa-0000-4000-8000-000000000001', 'Hora sem prazo', true) $$,
  '23514',
  null,
  'hora exige prazo'
);
select throws_ok(
  $$ insert into public.tasks (workspace_id, title, recurrence) values ('aaaaaaaa-0000-4000-8000-000000000001', 'Repete sem prazo', 'FREQ=DAILY') $$,
  '23514',
  null,
  'recorrência exige prazo'
);
select throws_ok(
  $$ insert into public.tasks (workspace_id, title, due_at, recurrence) values ('aaaaaaaa-0000-4000-8000-000000000001', 'Regra inválida', now(), 'todo dia') $$,
  '23514',
  null,
  'recorrência precisa ser RRULE'
);
select lives_ok(
  $$ insert into public.tasks (workspace_id, parent_id, title)
     values ('aaaaaaaa-0000-4000-8000-000000000001', 'aaaaaaaa-1111-4000-8000-000000000001', 'Conferir assinatura') $$,
  'subtarefa aponta para a tarefa mãe'
);

select lives_ok(
  $$ insert into public.saved_views (entity, name, filters) values ('tasks', 'Trabalho urgente', '{"priority": "high"}') $$,
  'cria visualização salva'
);
select throws_ok(
  $$ insert into public.saved_views (entity, name, filters) values ('tasks', 'Lista', '[]') $$,
  '23514',
  null,
  'filtros precisam ser objeto'
);

-- Bia não vê nem mexe no que é da Ana.
set local request.jwt.claims to '{"sub": "b0000000-0000-4000-8000-00000000000b", "role": "authenticated"}';
select is((select count(*)::int from public.tasks), 0, 'Bia não vê tarefas da Ana');
select is((select count(*)::int from public.saved_views), 0, 'Bia não vê visualizações da Ana');
update public.tasks set title = 'Invadida';
select throws_ok(
  $$ insert into public.tasks (workspace_id, parent_id, title)
     values ('bbbbbbbb-0000-4000-8000-000000000001', 'aaaaaaaa-1111-4000-8000-000000000001', 'Filha intrusa') $$,
  '23503',
  null,
  'não pendura subtarefa em tarefa de outra pessoa'
);

-- Espaço com tarefa aberta não vai para a lixeira.
set local request.jwt.claims to '{"sub": "a0000000-0000-4000-8000-00000000000a", "role": "authenticated"}';
select is((select title from public.tasks where id = 'aaaaaaaa-1111-4000-8000-000000000001'), 'Pagar fatura', 'update da Bia não alterou nada');
select throws_ok(
  $$ update public.workspaces set deleted_at = now() where id = 'aaaaaaaa-0000-4000-8000-000000000001' $$,
  'P0001',
  'espaço com itens ativos',
  'espaço com tarefa aberta não é excluído'
);
update public.tasks set deleted_at = now() where parent_id is not null;
select lives_ok(
  $$ update public.workspaces set deleted_at = now() where id = 'aaaaaaaa-0000-4000-8000-000000000001' $$,
  'sem tarefas abertas, o espaço pode ir para a lixeira'
);

reset request.jwt.claims;
set local role anon;
select throws_ok($$ select * from public.tasks $$, '42501', null, 'visitante sem login não lê tarefas');

select * from finish();
rollback;
