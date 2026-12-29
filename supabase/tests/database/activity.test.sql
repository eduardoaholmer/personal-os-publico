-- Histórico: RLS e formato.
begin;
create extension if not exists pgtap with schema extensions;

select plan(6);

insert into auth.users (id, instance_id, aud, role, email)
values
  ('a0000000-0000-4000-8000-00000000000a', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'ana@exemplo.test'),
  ('b0000000-0000-4000-8000-00000000000b', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'bia@exemplo.test');

insert into public.activity (user_id, entity_type, entity_id, action, data) values
  ('b0000000-0000-4000-8000-00000000000b', 'tasks', 'c0000000-0000-4000-8000-00000000000c', 'sync_conflict', '{"choice": "mine"}');

set local role authenticated;
set local request.jwt.claims to '{"sub": "a0000000-0000-4000-8000-00000000000a", "role": "authenticated"}';

select is((select count(*) from public.activity)::int, 0, 'não vê o histórico de outra pessoa');

select lives_ok(
  $$ insert into public.activity (entity_type, entity_id, action, data)
     values ('tasks', 'd0000000-0000-4000-8000-00000000000d', 'sync_conflict',
             '{"choice": "theirs", "discarded": {"title": "Deste aparelho"}}') $$,
  'grava a versão descartada'
);

select is(
  (select user_id from public.activity),
  'a0000000-0000-4000-8000-00000000000a'::uuid,
  'o dono é quem gravou'
);

select throws_ok(
  $$ insert into public.activity (user_id, entity_type, entity_id, action)
     values ('b0000000-0000-4000-8000-00000000000b', 'tasks', 'd0000000-0000-4000-8000-00000000000d', 'x') $$,
  '42501', null,
  'não grava no histórico de outra pessoa'
);

select throws_ok(
  $$ insert into public.activity (entity_type, entity_id, action, data)
     values ('tasks', 'd0000000-0000-4000-8000-00000000000d', 'x', '[]') $$,
  '23514', null,
  'data precisa ser um objeto'
);

update public.activity set action = 'outro' where user_id = 'b0000000-0000-4000-8000-00000000000b';
reset role;
select is(
  (select action from public.activity where user_id = 'b0000000-0000-4000-8000-00000000000b'),
  'sync_conflict',
  'não altera o histórico de outra pessoa'
);

select * from finish();
rollback;
