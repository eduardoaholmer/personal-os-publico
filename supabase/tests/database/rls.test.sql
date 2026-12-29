-- RLS da Etapa 1: um usuário não lê nem altera linhas de outro.
-- Roda com `npm run test:db` (precisa do Supabase local ligado).
begin;
create extension if not exists pgtap with schema extensions;

select plan(22);

-- Duas contas de teste --------------------------------------------------------
insert into auth.users (id, instance_id, aud, role, email)
values
  ('a0000000-0000-4000-8000-00000000000a', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'ana@exemplo.test'),
  ('b0000000-0000-4000-8000-00000000000b', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'bia@exemplo.test');

select is(
  (select count(*)::int from public.profiles
    where id in ('a0000000-0000-4000-8000-00000000000a', 'b0000000-0000-4000-8000-00000000000b')),
  2,
  'o cadastro cria um perfil para cada conta'
);

-- Ana cria um espaço ----------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub": "a0000000-0000-4000-8000-00000000000a", "role": "authenticated"}';

select lives_ok(
  $$ insert into public.workspaces (id, name, color, updated_at)
     values ('a1000000-0000-4000-8000-0000000000a1', 'Pessoal', 'cyan', '2000-01-01') $$,
  'Ana cria um espaço sem informar user_id'
);
select is(
  (select user_id from public.workspaces where id = 'a1000000-0000-4000-8000-0000000000a1'),
  'a0000000-0000-4000-8000-00000000000a'::uuid,
  'user_id vem de auth.uid()'
);
select is(
  (select updated_at from public.workspaces where id = 'a1000000-0000-4000-8000-0000000000a1'),
  now(),
  'updated_at é carimbado pelo servidor na criação'
);
select is((select count(*)::int from public.workspaces), 1, 'Ana vê o próprio espaço');
select is((select count(*)::int from public.profiles), 1, 'Ana vê só o próprio perfil');

-- Bia tenta mexer no que é da Ana ---------------------------------------------
set local request.jwt.claims to '{"sub": "b0000000-0000-4000-8000-00000000000b", "role": "authenticated"}';

select is((select count(*)::int from public.workspaces), 0, 'Bia não lê espaços da Ana');
select is(
  (select count(*)::int from public.profiles where id = 'a0000000-0000-4000-8000-00000000000a'),
  0,
  'Bia não lê o perfil da Ana'
);
select is_empty(
  $$ update public.workspaces set name = 'Invadido'
     where id = 'a1000000-0000-4000-8000-0000000000a1' returning id $$,
  'Bia não altera espaços da Ana'
);
select is_empty(
  $$ delete from public.workspaces
     where id = 'a1000000-0000-4000-8000-0000000000a1' returning id $$,
  'Bia não apaga espaços da Ana'
);
select is_empty(
  $$ update public.profiles set display_name = 'Invadido'
     where id = 'a0000000-0000-4000-8000-00000000000a' returning id $$,
  'Bia não altera o perfil da Ana'
);
select throws_ok(
  $$ insert into public.workspaces (name, user_id)
     values ('Intruso', 'a0000000-0000-4000-8000-00000000000a') $$,
  '42501',
  null,
  'Bia não cria espaço em nome da Ana'
);
select throws_ok(
  $$ insert into public.profiles (id) values ('a0000000-0000-4000-8000-00000000000a') $$,
  '42501',
  null,
  'Bia não cria perfil em nome da Ana'
);
select lives_ok(
  $$ insert into public.workspaces (id, name) values ('b1000000-0000-4000-8000-0000000000b1', 'Estudos') $$,
  'Bia cria o próprio espaço'
);
select throws_ok(
  $$ update public.workspaces set user_id = 'a0000000-0000-4000-8000-00000000000a'
     where id = 'b1000000-0000-4000-8000-0000000000b1' $$,
  '42501',
  null,
  'Bia não transfere um espaço para a Ana'
);
select is_empty(
  $$ update public.profiles set id = 'a0000000-0000-4000-8000-00000000000a'
     where id = 'a0000000-0000-4000-8000-00000000000a' returning id $$,
  'Bia não assume o perfil da Ana'
);

-- De volta à Ana: nada mudou --------------------------------------------------
set local request.jwt.claims to '{"sub": "a0000000-0000-4000-8000-00000000000a", "role": "authenticated"}';

select results_eq(
  $$ select name from public.workspaces $$,
  $$ values ('Pessoal'::text) $$,
  'Ana continua vendo só o espaço dela, com o nome original'
);
select lives_ok(
  $$ update public.workspaces set name = 'Vida pessoal', updated_at = '2000-01-01', created_at = '2000-01-01'
     where id = 'a1000000-0000-4000-8000-0000000000a1' $$,
  'Ana altera o próprio espaço'
);
select is(
  (select updated_at from public.workspaces where id = 'a1000000-0000-4000-8000-0000000000a1'),
  now(),
  'updated_at é carimbado pelo servidor na alteração'
);
select isnt(
  (select created_at from public.workspaces where id = 'a1000000-0000-4000-8000-0000000000a1'),
  '2000-01-01'::timestamptz,
  'created_at não muda depois de criado'
);

-- Sem login ---------------------------------------------------------------------
reset request.jwt.claims;
set local role anon;

select throws_ok(
  $$ select * from public.workspaces $$,
  '42501',
  null,
  'visitante sem login não acessa espaços'
);
select throws_ok(
  $$ select * from public.profiles $$,
  '42501',
  null,
  'visitante sem login não acessa perfis'
);

select * from finish();
rollback;
