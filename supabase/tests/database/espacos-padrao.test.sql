-- Espaços padrão: criados uma vez por conta, só para quem pediu.
begin;
create extension if not exists pgtap with schema extensions;

select plan(11);

insert into auth.users (id, instance_id, aud, role, email)
values
  ('a0000000-0000-4000-8000-00000000000a', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'ana@exemplo.test'),
  ('b0000000-0000-4000-8000-00000000000b', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'bia@exemplo.test');

set local role authenticated;
set local request.jwt.claims to '{"sub": "a0000000-0000-4000-8000-00000000000a", "role": "authenticated"}';

select results_eq(
  $$ select name, color from public.seed_default_workspaces() $$,
  $$ values ('Pessoal'::text, 'cyan'::text), ('Trabalho', 'blue'), ('Projetos pessoais', 'violet'), ('Estudos', 'magenta') $$,
  'o primeiro acesso cria os quatro espaços na ordem do desenho'
);
select is((select count(*)::int from public.seed_default_workspaces()), 4, 'chamar de novo não duplica');
select ok(
  (select preferences ? 'workspaces_seeded_at' from public.profiles),
  'o perfil guarda que os espaços já foram criados'
);

set local request.jwt.claims to '{"sub": "b0000000-0000-4000-8000-00000000000b", "role": "authenticated"}';
select is((select count(*)::int from public.seed_default_workspaces()), 4, 'outra conta ganha os próprios espaços');
select is((select count(*)::int from public.workspaces), 4, 'e continua vendo só os dela');

set local request.jwt.claims to '{"sub": "a0000000-0000-4000-8000-00000000000a", "role": "authenticated"}';
update public.workspaces set deleted_at = now();
select is((select count(*)::int from public.seed_default_workspaces()), 0, 'apagar tudo não traz os padrões de volta');

select is(
  (select preferences ->> 'transparency' from public.merge_profile_preferences('{"transparency": "reduced"}')),
  'reduced',
  'preferências: grava a chave nova'
);
select ok(
  (select preferences ? 'workspaces_seeded_at' from public.profiles),
  'preferências: mantém as chaves que já existiam'
);
select throws_ok(
  $$ select public.merge_profile_preferences('[1, 2]') $$,
  '23514',
  null,
  'preferências: recusa o que não é objeto'
);

reset request.jwt.claims;
set local role anon;
select throws_ok(
  $$ select public.seed_default_workspaces() $$,
  '42501',
  null,
  'visitante sem login não chama a função'
);

set local role authenticated;
select throws_ok(
  $$ select public.seed_default_workspaces() $$,
  '42501',
  'sem sessão',
  'sem usuário no token, a função recusa'
);

select * from finish();
rollback;
