-- Eventos do app: RLS, regras de horário e a exceção por tarefa (tasks.calendar).
begin;
create extension if not exists pgtap with schema extensions;

select plan(14);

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
  $$ insert into public.events (id, workspace_id, title, starts_at, ends_at)
     values ('aaaaaaaa-2222-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000001', 'Dentista',
             '2026-12-21 13:00Z', '2026-12-21 14:00Z') $$,
  'cria evento com hora no próprio espaço'
);
select is(
  (select user_id::text from public.events),
  'a0000000-0000-4000-8000-00000000000a',
  'user_id vem do token'
);
select lives_ok(
  $$ insert into public.events (workspace_id, title, all_day, starts_on, ends_on)
     values ('aaaaaaaa-0000-4000-8000-000000000001', 'Feriado', true, '2026-12-25', '2026-12-25') $$,
  'cria evento de dia inteiro com fim igual ao início'
);
select throws_ok(
  $$ insert into public.events (workspace_id, title, starts_at, ends_at)
     values ('bbbbbbbb-0000-4000-8000-000000000001', 'Intruso', '2026-12-21 13:00Z', '2026-12-21 14:00Z') $$,
  '23503',
  null,
  'não cria evento no espaço de outra pessoa'
);
select throws_ok(
  $$ insert into public.events (workspace_id, title, starts_at, ends_at)
     values ('aaaaaaaa-0000-4000-8000-000000000001', 'Ao contrário', '2026-12-21 14:00Z', '2026-12-21 13:00Z') $$,
  '23514',
  null,
  'fim antes do início é recusado'
);
select throws_ok(
  $$ insert into public.events (workspace_id, title, all_day, starts_on, ends_on, starts_at)
     values ('aaaaaaaa-0000-4000-8000-000000000001', 'Misturado', true, '2026-12-25', '2026-12-25', '2026-12-25 10:00Z') $$,
  '23514',
  null,
  'dia inteiro não aceita horário'
);
select throws_ok(
  $$ insert into public.events (workspace_id, title, starts_at)
     values ('aaaaaaaa-0000-4000-8000-000000000001', 'Sem fim', '2026-12-21 13:00Z') $$,
  '23514',
  null,
  'evento com hora exige o fim'
);
select throws_ok(
  $$ insert into public.events (workspace_id, title, starts_at, ends_at)
     values ('aaaaaaaa-0000-4000-8000-000000000001', '   ', '2026-12-21 13:00Z', '2026-12-21 14:00Z') $$,
  '23514',
  null,
  'título vazio é recusado'
);

select lives_ok(
  $$ insert into public.tasks (id, workspace_id, title)
     values ('aaaaaaaa-1111-4000-8000-000000000009', 'aaaaaaaa-0000-4000-8000-000000000001', 'Ligar para o banco') $$,
  'tarefa nasce sem exceção de agenda'
);
select lives_ok(
  $$ update public.tasks set calendar = 'on' where id = 'aaaaaaaa-1111-4000-8000-000000000009' $$,
  'tarefa aceita calendar = on'
);
select throws_ok(
  $$ update public.tasks set calendar = 'talvez' where id = 'aaaaaaaa-1111-4000-8000-000000000009' $$,
  '23514',
  null,
  'calendar só aceita on e off'
);

set local request.jwt.claims to '{"sub": "b0000000-0000-4000-8000-00000000000b", "role": "authenticated"}';

select is((select count(*) from public.events), 0::bigint, 'Bia não vê os eventos da Ana');
select is_empty(
  $$ update public.events set title = 'Invadido' returning id $$,
  'Bia não altera os eventos da Ana'
);
select is_empty(
  $$ delete from public.events returning id $$,
  'Bia não apaga os eventos da Ana'
);

select * from finish();
rollback;
