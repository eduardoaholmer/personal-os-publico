-- O conector do Claude: mesma conta, token com client_id. Lê e cria, não apaga e não alcança finanças.
begin;
create extension if not exists pgtap with schema extensions;

select plan(27);

-- Tabela ou função nova sem decisão sobre o conector: falha aqui.
select is_empty(
  $$ select c.relname from pg_class c
     where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p', 'v', 'm')
       and not exists (
         select 1 from pg_policy p where p.polrelid = c.oid and not p.polpermissive and p.polname like 'conector: %') $$,
  'toda tabela diz o que o conector pode'
);
select is_empty(
  $$ select c.relname from pg_class c
     where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'
       and not exists (
         select 1 from pg_policy p where p.polrelid = c.oid and not p.polpermissive
           and p.polname like 'conector: %' and p.polcmd in ('d', '*')) $$,
  'em nenhuma tabela ele apaga'
);
select is_empty(
  $$ select c.relname from pg_class c
     where c.relnamespace = 'public'::regnamespace and c.relname like 'finance%' and c.relkind = 'r'
       and not exists (
         select 1 from pg_policy p where p.polrelid = c.oid and not p.polpermissive
           and p.polname = 'conector: não alcança' and p.polcmd = '*') $$,
  'nenhuma tabela de finanças fica de fora da trava'
);
select is_empty(
  $$ select p.proname from pg_proc p
     where p.pronamespace = 'public'::regnamespace and p.prosecdef
       and p.prorettype <> 'trigger'::regtype
       and has_function_privilege('authenticated', p.oid, 'execute')
       and p.prosrc !~ 'refuse_connector|client_id' $$,
  'toda função com poder maior confere o conector'
);

insert into auth.users (id, instance_id, aud, role, email)
values
  ('a0000000-0000-4000-8000-00000000000a', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'ana@exemplo.test'),
  ('b0000000-0000-4000-8000-00000000000b', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'bia@exemplo.test');
insert into public.workspaces (id, user_id, name) values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-00000000000a', 'Pessoal da Ana'),
  ('bbbbbbbb-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-00000000000b', 'Pessoal da Bia');
insert into public.projects (id, user_id, workspace_id, name) values
  ('aaaaaaaa-2222-4000-8000-000000000001', 'a0000000-0000-4000-8000-00000000000a', 'aaaaaaaa-0000-4000-8000-000000000001', 'Site');
insert into public.tasks (id, user_id, workspace_id, title, deleted_at) values
  ('aaaaaaaa-1111-4000-8000-000000000001', 'a0000000-0000-4000-8000-00000000000a', 'aaaaaaaa-0000-4000-8000-000000000001', 'Ligar', null),
  ('aaaaaaaa-1111-4000-8000-000000000002', 'a0000000-0000-4000-8000-00000000000a', 'aaaaaaaa-0000-4000-8000-000000000001', 'Na lixeira', now()),
  ('bbbbbbbb-1111-4000-8000-000000000001', 'b0000000-0000-4000-8000-00000000000b', 'bbbbbbbb-0000-4000-8000-000000000001', 'Da Bia', null);
insert into public.finance_categories (id, user_id, name) values
  ('aaaaaaaa-7777-4000-8000-000000000001', 'a0000000-0000-4000-8000-00000000000a', 'Mercado de teste');
insert into public.activity (user_id, entity_type, entity_id, action) values
  ('a0000000-0000-4000-8000-00000000000a', 'tasks', 'aaaaaaaa-1111-4000-8000-000000000001', 'teste');
insert into storage.objects (bucket_id, name, owner_id) values
  ('project-files', 'a0000000-0000-4000-8000-00000000000a/aaaaaaaa-5555-4000-8000-000000000001', 'a0000000-0000-4000-8000-00000000000a');

-- Pelo app, nada muda.
set local role authenticated;
set local request.jwt.claims to '{"sub": "a0000000-0000-4000-8000-00000000000a", "role": "authenticated"}';
select is((select count(*)::int from public.finance_categories where name = 'Mercado de teste'), 1, 'pelo app: finanças continuam abertas');
select is((select count(*)::int from storage.objects where bucket_id = 'project-files'), 1, 'pelo app: os arquivos também');
select lives_ok($$ select public.push_subscribe('https://aviso.test/1', 'chave', 'segredo') $$, 'pelo app: liga os avisos');
select lives_ok(
  $$ update public.tasks set deleted_at = now() where id = 'aaaaaaaa-1111-4000-8000-000000000001' $$,
  'pelo app: manda para a lixeira'
);
select lives_ok(
  $$ update public.tasks set deleted_at = null where id = 'aaaaaaaa-1111-4000-8000-000000000001' $$,
  'pelo app: tira da lixeira'
);

-- Pelo conector.
set local request.jwt.claims to '{"sub": "a0000000-0000-4000-8000-00000000000a", "role": "authenticated", "client_id": "c0000000-0000-4000-8000-00000000000c"}';
select is((select count(*)::int from public.finance_categories), 0, 'não lê finanças');
select throws_ok(
  $$ insert into public.finance_categories (name) values ('Intrusa') $$, '42501', null, 'não cria nada em finanças');
select is((select count(*)::int from storage.objects), 0, 'não vê arquivos');
select is((select count(*)::int from public.activity), 0, 'não lê o histórico');
select is((select count(*)::int from public.push_subscriptions), 0, 'não vê os aparelhos');
select throws_ok(
  $$ select public.push_subscribe('https://aviso.test/2', 'chave', 'segredo') $$, '42501', null, 'não liga avisos');
select throws_ok(
  $$ select public.retry_calendar_link('task', 'aaaaaaaa-1111-4000-8000-000000000001') $$, '42501', null,
  'não mexe no vínculo com o Google');
select throws_ok(
  $$ select public.resolve_calendar_conflict('task', 'aaaaaaaa-1111-4000-8000-000000000001', 'app') $$, '42501', null,
  'não resolve conflito com o Google');
select is(public.google_calendar_status() ->> 'email', null, 'não vê o e-mail da agenda conectada');

select is((select count(*)::int from public.tasks where id = 'aaaaaaaa-1111-4000-8000-000000000001'), 1, 'lê as tarefas');
select is((select count(*)::int from public.tasks where title = 'Da Bia'), 0, 'e só as da própria pessoa');
select lives_ok(
  $$ insert into public.tasks (workspace_id, title) values ('aaaaaaaa-0000-4000-8000-000000000001', 'Pelo Claude') $$,
  'cria tarefa');
select lives_ok(
  $$ update public.tasks set title = 'Ligar hoje' where id = 'aaaaaaaa-1111-4000-8000-000000000001' $$,
  'altera tarefa');
select throws_ok(
  $$ update public.tasks set deleted_at = now() where id = 'aaaaaaaa-1111-4000-8000-000000000001' $$, '42501', null,
  'não manda para a lixeira');
delete from public.tasks where id = 'aaaaaaaa-1111-4000-8000-000000000001';
update public.tasks set deleted_at = null where id = 'aaaaaaaa-1111-4000-8000-000000000002';
update public.projects set name = 'Trocado' where id = 'aaaaaaaa-2222-4000-8000-000000000001';
select throws_ok(
  $$ insert into public.projects (workspace_id, name) values ('aaaaaaaa-0000-4000-8000-000000000001', 'Novo') $$,
  '42501', null, 'não cria projeto');

reset role;
select is(
  (select title from public.tasks where id = 'aaaaaaaa-1111-4000-8000-000000000001'), 'Ligar hoje',
  'apagar não tem efeito');
select isnt(
  (select deleted_at from public.tasks where id = 'aaaaaaaa-1111-4000-8000-000000000002'), null,
  'o que está na lixeira continua lá');
select is(
  (select name from public.projects where id = 'aaaaaaaa-2222-4000-8000-000000000001'), 'Site',
  'não altera projeto');

select * from finish();
rollback;
