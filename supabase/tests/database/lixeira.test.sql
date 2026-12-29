-- Lixeira: lista, prazo de 30 dias, excluir de vez sem derrubar o histórico; e a conta da cópia.
begin;
create extension if not exists pgtap with schema extensions;

select plan(36);

-- Tabela nova com deleted_at sem decisão sobre a lixeira: falha aqui. As da segunda lista são marcas de
-- "desmarcado" ou "fora da lista", e não coisas que a pessoa excluiu.
select is_empty(
  $$ select c.table_name::text from information_schema.columns c
     where c.table_schema = 'public' and c.column_name = 'deleted_at'
       and not (c.table_name::text = any (private.trash_tables()))
       and c.table_name not in ('habit_logs', 'food_entries', 'food_groceries', 'food_items', 'food_meals') $$,
  'toda tabela com deleted_at está na lixeira ou é uma marca'
);
select is_empty(
  $$ select t from unnest(private.trash_tables()) t
     where position('''' || t || '''' in (select prosrc from pg_proc where proname = 'trash_items')) = 0 $$,
  'a lista mostra todas as tabelas da lixeira'
);
-- Tabela nova sem decisão sobre a cópia de segurança: falha aqui. As da lista não são itens que a pessoa
-- reconhece, ou são deste aparelho e destas conexões. No app, a lista está em features/backup/tables.ts.
select is_empty(
  $$ select c.table_name::text from information_schema.columns c
     join information_schema.tables t using (table_schema, table_name)
     where c.table_schema = 'public' and c.column_name = 'user_id' and t.table_type = 'BASE TABLE'
       and position('''' || c.table_name || '''' in (select prosrc from pg_proc where proname = 'backup_status')) = 0
       and c.table_name not in ('workspaces', 'food_meals', 'entity_links', 'widget_layouts', 'activity',
         'calendar_links', 'push_subscriptions', 'project_repos') $$,
  'a conta da cópia inclui todas as tabelas da pessoa'
);
select is((select count(*)::int from cron.job where jobname = 'trash-sweep'), 1, 'a limpeza está agendada');

insert into auth.users (id, instance_id, aud, role, email) values
  ('a0000000-0000-4000-8000-00000000000a', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'ana@exemplo.test'),
  ('b0000000-0000-4000-8000-00000000000b', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'bia@exemplo.test');
insert into public.workspaces (id, user_id, name) values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-00000000000a', 'Casa'),
  ('bbbbbbbb-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-00000000000b', 'Da Bia');
insert into public.workspaces (id, user_id, name, deleted_at) values
  ('aaaaaaaa-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-00000000000a', 'Antigo', now());
insert into public.projects (id, user_id, workspace_id, name) values
  ('aaaaaaaa-2222-4000-8000-000000000001', 'a0000000-0000-4000-8000-00000000000a', 'aaaaaaaa-0000-4000-8000-000000000001', 'Site');
insert into public.tasks (id, user_id, workspace_id, parent_id, title, deleted_at) values
  ('aaaaaaaa-1111-4000-8000-000000000001', 'a0000000-0000-4000-8000-00000000000a', 'aaaaaaaa-0000-4000-8000-000000000001', null, 'Viva', null),
  ('aaaaaaaa-1111-4000-8000-000000000002', 'a0000000-0000-4000-8000-00000000000a', 'aaaaaaaa-0000-4000-8000-000000000001', null, 'Comparar planos', now()),
  ('aaaaaaaa-1111-4000-8000-000000000003', 'a0000000-0000-4000-8000-00000000000a', 'aaaaaaaa-0000-4000-8000-000000000001', 'aaaaaaaa-1111-4000-8000-000000000002', 'Ligar', null),
  ('aaaaaaaa-1111-4000-8000-000000000004', 'a0000000-0000-4000-8000-00000000000a', 'aaaaaaaa-0000-4000-8000-000000000001', 'aaaaaaaa-1111-4000-8000-000000000002', 'Excluída antes', now()),
  ('aaaaaaaa-1111-4000-8000-000000000005', 'a0000000-0000-4000-8000-00000000000a', 'aaaaaaaa-0000-4000-8000-000000000001', null, 'De antes da lixeira', now() - interval '90 days'),
  ('bbbbbbbb-1111-4000-8000-000000000001', 'b0000000-0000-4000-8000-00000000000b', 'bbbbbbbb-0000-4000-8000-000000000001', null, 'Da Bia', now());
insert into public.notes (id, user_id, workspace_id, title, content, deleted_at) values
  ('aaaaaaaa-3333-4000-8000-000000000001', 'a0000000-0000-4000-8000-00000000000a', 'aaaaaaaa-0000-4000-8000-000000000001', 'Convite', repeat('a', 900), now()),
  ('aaaaaaaa-3333-4000-8000-000000000002', 'a0000000-0000-4000-8000-00000000000a', 'aaaaaaaa-0000-4000-8000-000000000001', '', '', now());
insert into public.entity_links (user_id, source_type, source_id, target_type, target_id) values
  ('a0000000-0000-4000-8000-00000000000a', 'note', 'aaaaaaaa-3333-4000-8000-000000000001', 'task', 'aaaaaaaa-1111-4000-8000-000000000003');
insert into public.activity (user_id, entity_type, entity_id, action, data) values
  ('a0000000-0000-4000-8000-00000000000a', 'tasks', 'aaaaaaaa-1111-4000-8000-000000000002', 'sync_conflict', '{"kept": "x"}');
insert into public.habits (id, user_id, workspace_id, name, frequency, deleted_at) values
  ('aaaaaaaa-4444-4000-8000-000000000001', 'a0000000-0000-4000-8000-00000000000a', 'aaaaaaaa-0000-4000-8000-000000000001', 'Alongar', 'daily', now()),
  ('aaaaaaaa-4444-4000-8000-000000000002', 'a0000000-0000-4000-8000-00000000000a', 'aaaaaaaa-0000-4000-8000-000000000001', 'Ler', 'daily', now());
insert into public.habit_logs (user_id, habit_id, day) values
  ('a0000000-0000-4000-8000-00000000000a', 'aaaaaaaa-4444-4000-8000-000000000001', current_date),
  ('a0000000-0000-4000-8000-00000000000a', 'aaaaaaaa-4444-4000-8000-000000000002', current_date);
insert into public.goals (id, user_id, workspace_id, name, target, source, habit_id, starts_on) values
  ('aaaaaaaa-5555-4000-8000-000000000001', 'a0000000-0000-4000-8000-00000000000a', 'aaaaaaaa-0000-4000-8000-000000000001', 'Ler 100 dias', 100, 'habit', 'aaaaaaaa-4444-4000-8000-000000000002', current_date);
insert into public.finance_categories (id, user_id, name, deleted_at) values
  ('aaaaaaaa-7777-4000-8000-000000000001', 'a0000000-0000-4000-8000-00000000000a', 'Lazer de teste', now());

set local role authenticated;
set local request.jwt.claims to '{"sub": "a0000000-0000-4000-8000-00000000000a", "role": "authenticated"}';

-- A lista.
select results_eq(
  $$ select kind, coalesce(item ->> 'title', item ->> 'name') from public.trash_items() order by 1, 2 $$,
  $$ values ('habits', 'Alongar'), ('habits', 'Ler'), ('notes', 'Convite'),
            ('tasks', 'Comparar planos'), ('tasks', 'De antes da lixeira'), ('workspaces', 'Antigo') $$,
  'só o que é da pessoa, sem o vivo, sem nota em branco e sem a subtarefa que volta com a tarefa');
select is(
  (select array_agg(kind) from public.trash_items(true)), array['finance_categories'],
  'Finanças vêm sozinhas, só quando pedidas');
select is(
  (select expires_at from public.trash_items() where item ->> 'title' = 'De antes da lixeira'),
  public.trash_since() + interval '30 days', 'o que já estava lá conta do dia em que a lixeira entrou');
select is(
  (select expires_at - deleted_at from public.trash_items() where item ->> 'title' = 'Comparar planos'),
  interval '30 days', 'o resto conta do dia em que foi excluído');
select is(
  (select (extra ->> 'count')::int from public.trash_items() where item ->> 'title' = 'Comparar planos'), 1,
  'diz quantas subtarefas voltam junto');
select is(
  (select length(item ->> 'content') from public.trash_items() where kind = 'notes'), 600, 'da nota vem só o começo');
select is((select count(*)::int from public.trash_items() where item ? 'user_id'), 0, 'sem o dono na resposta');

-- Pelo conector, nada.
set local request.jwt.claims to '{"sub": "a0000000-0000-4000-8000-00000000000a", "role": "authenticated", "client_id": "c0000000-0000-4000-8000-00000000000c"}';
select is((select count(*)::int from public.trash_items()), 0, 'o conector não vê a lixeira');
select throws_ok(
  $$ select public.trash_delete('[{"kind": "tasks", "id": "aaaaaaaa-1111-4000-8000-000000000002"}]') $$, '42501', null,
  'nem exclui de vez');
select throws_ok($$ select public.backup_status() $$, '42501', null, 'nem conta o que há para copiar');
set local request.jwt.claims to '{"sub": "a0000000-0000-4000-8000-00000000000a", "role": "authenticated"}';

-- Restaurar é um update comum.
update public.notes set deleted_at = null where id = 'aaaaaaaa-3333-4000-8000-000000000001';
select is((select count(*)::int from public.trash_items() where kind = 'notes'), 0, 'restaurada, sai da lista');

-- Excluir de vez.
select lives_ok(
  $$ select public.trash_delete('[
       {"kind": "habits", "id": "aaaaaaaa-4444-4000-8000-000000000001"},
       {"kind": "habits", "id": "aaaaaaaa-4444-4000-8000-000000000002"},
       {"kind": "tasks", "id": "aaaaaaaa-1111-4000-8000-000000000001"},
       {"kind": "tasks", "id": "aaaaaaaa-1111-4000-8000-000000000002"},
       {"kind": "tasks", "id": "bbbbbbbb-1111-4000-8000-000000000001"}]') $$, 'exclui de vez uma lista');
select throws_ok(
  $$ select public.trash_delete('[{"kind": "profiles", "id": "a0000000-0000-4000-8000-00000000000a"}]') $$, '22023', null,
  'só alcança as tabelas da lixeira');
select throws_ok($$ select private.trash_sweep() $$, '42501', null, 'a limpeza não é chamada pelo app');
select is(
  (select array_agg(item ->> 'name') from public.trash_items() where kind = 'habits'), null,
  'os dois hábitos saem da lista');

reset role;
select is((select title from public.tasks where id = 'aaaaaaaa-1111-4000-8000-000000000001'), 'Viva', 'o que está vivo não é apagado');
select is((select count(*)::int from public.tasks where id = 'bbbbbbbb-1111-4000-8000-000000000001'), 1, 'nem o que é de outra pessoa');
select is(
  (select count(*)::int from public.tasks where id in ('aaaaaaaa-1111-4000-8000-000000000002', 'aaaaaaaa-1111-4000-8000-000000000003', 'aaaaaaaa-1111-4000-8000-000000000004')),
  0, 'a tarefa vai com as subtarefas');
select is((select count(*)::int from public.entity_links where user_id = 'a0000000-0000-4000-8000-00000000000a'), 0, 'o vínculo com a subtarefa vai junto');
select is((select count(*)::int from public.activity where entity_id = 'aaaaaaaa-1111-4000-8000-000000000002'), 0, 'e os valores antigos do histórico');
select is((select count(*)::int from public.habits where id = 'aaaaaaaa-4444-4000-8000-000000000001'), 0, 'o hábito sem meta é apagado');
select is((select count(*)::int from public.habit_logs where habit_id = 'aaaaaaaa-4444-4000-8000-000000000001'), 0, 'com os dias dele');
select is(
  (select deleted_at from public.habits where id = 'aaaaaaaa-4444-4000-8000-000000000002'), 'epoch'::timestamptz,
  'o que conta para uma meta fica guardado, sem volta');
select is((select count(*)::int from public.habit_logs where habit_id = 'aaaaaaaa-4444-4000-8000-000000000002'), 1, 'com os dias da meta');

-- A limpeza diária.
update public.tasks set deleted_at = now() where id = 'aaaaaaaa-1111-4000-8000-000000000001';
update public.goals set deleted_at = now() where id = 'aaaaaaaa-5555-4000-8000-000000000001';
select private.trash_sweep();
select is((select count(*)::int from public.tasks where user_id = 'a0000000-0000-4000-8000-00000000000a'), 2, 'antes do prazo, nada some');
delete from public.goals where id = 'aaaaaaaa-5555-4000-8000-000000000001';
create or replace function public.trash_since() returns timestamptz language sql immutable set search_path = '' as $$ select now() - interval '60 days' $$;
select private.trash_sweep();
select is(
  (select array_agg(title) from public.tasks where user_id = 'a0000000-0000-4000-8000-00000000000a'), array['Viva'],
  'passado o prazo, some de vez');
select is((select count(*)::int from public.habits where user_id = 'a0000000-0000-4000-8000-00000000000a'), 0, 'e o que esperava a meta também');
select is((select count(*)::int from public.workspaces where name = 'Antigo'), 1, 'o espaço excluído hoje ainda está lá');

-- A conta da cópia.
set local role authenticated;
select is((public.backup_status() #>> '{modules,notes,total}')::int, 1, 'conta o que está vivo');
select is((public.backup_status() #>> '{modules,notes,changed}')::int, 1, 'sem cópia, tudo está fora dela');
select is(
  (public.backup_status(now() + interval '1 second') #>> '{modules,notes,changed}')::int, 0, 'com uma cópia nova, nada está');
select is(
  (public.backup_status(now() + interval '1 second') #>> '{modules,finance,changed}')::int,
  (public.backup_status() #>> '{modules,finance,total}')::int, 'Finanças têm a sua própria data');

select * from finish();
rollback;
