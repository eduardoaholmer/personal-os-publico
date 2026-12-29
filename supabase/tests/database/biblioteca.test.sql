-- Biblioteca: RLS, só endereços da web, lido e atalho, e a trava do espaço.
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
  $$ insert into public.saved_links (id, workspace_id, url, title)
     values ('aaaaaaaa-9999-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000001', 'https://exemplo.com/artigo', 'Um artigo') $$,
  'endereço e nome bastam'
);
select is((select kind from public.saved_links), 'read', 'sem dizer nada, é para ler');
select throws_ok(
  $$ insert into public.saved_links (workspace_id, url, title) values ('aaaaaaaa-0000-4000-8000-000000000001', 'javascript:alert(1)', 'Código') $$,
  '23514', null, 'endereço que roda código é recusado'
);
select throws_ok(
  $$ insert into public.saved_links (workspace_id, url, title) values ('aaaaaaaa-0000-4000-8000-000000000001', 'https://exemplo.com/a b', 'Com espaço') $$,
  '23514', null, 'endereço com espaço é recusado'
);
select throws_ok(
  $$ insert into public.saved_links (workspace_id, url, title) values ('aaaaaaaa-0000-4000-8000-000000000001', 'https://exemplo.com', ' ') $$,
  '23514', null, 'nome vazio é recusado'
);
select throws_ok(
  $$ insert into public.saved_links (workspace_id, url, title)
     values ('bbbbbbbb-0000-4000-8000-000000000001', 'https://exemplo.com', 'Intruso') $$,
  '23503', null, 'não guarda no espaço de outra pessoa'
);
select throws_ok(
  $$ insert into public.saved_links (workspace_id, url, title, kind, read_at)
     values ('aaaaaaaa-0000-4000-8000-000000000001', 'https://exemplo.com', 'Agenda', 'shortcut', now()) $$,
  '23514', null, 'atalho não tem data de leitura'
);
select ok(
  (select medium is null and takeaway = '' from public.saved_links),
  'sem escolha, o tipo sai do endereço, e nada ficou escrito'
);
select lives_ok(
  $$ update public.saved_links set medium = 'listen', takeaway = 'Ouvir antes de responder.' $$,
  'guarda o tipo escolhido e o que ficou'
);
select throws_ok(
  $$ update public.saved_links set medium = 'smell' $$, '23514', null, 'só ler, ver ou ouvir'
);
select throws_ok(
  $$ update public.saved_links set takeaway = repeat('a', 601) $$, '23514', null, 'o que ficou é uma linha'
);

-- Trava do espaço -----------------------------------------------------------------------

select throws_ok(
  $$ update public.workspaces set deleted_at = now() where id = 'aaaaaaaa-0000-4000-8000-000000000001' $$,
  'P0001', null, 'espaço com link por ler não vai para a lixeira'
);
update public.saved_links set read_at = now();
select lives_ok(
  $$ update public.workspaces set deleted_at = now() where id = 'aaaaaaaa-0000-4000-8000-000000000001' $$,
  'com tudo lido, vai'
);
update public.workspaces set deleted_at = null;
update public.saved_links set kind = 'shortcut', read_at = null;
select throws_ok(
  $$ update public.workspaces set deleted_at = now() where id = 'aaaaaaaa-0000-4000-8000-000000000001' $$,
  'P0001', null, 'espaço com atalho também não vai'
);

-- Outra pessoa ------------------------------------------------------------------------------

set local request.jwt.claims to '{"sub": "b0000000-0000-4000-8000-00000000000b", "role": "authenticated"}';
select is((select count(*)::int from public.saved_links), 0, 'a outra pessoa não vê os links');
with changed as (update public.saved_links set title = 'Meu' returning 1)
select is((select count(*)::int from changed), 0, 'nem altera');
with gone as (delete from public.saved_links returning 1)
select is((select count(*)::int from gone), 0, 'nem apaga');
select throws_ok(
  $$ insert into public.saved_links (user_id, workspace_id, url, title)
     values ('a0000000-0000-4000-8000-00000000000a', 'aaaaaaaa-0000-4000-8000-000000000001', 'https://exemplo.com', 'Em nome da Ana') $$,
  '42501', null, 'não cria em nome de outra pessoa'
);
select lives_ok(
  $$ insert into public.saved_links (workspace_id, url, title)
     values ('bbbbbbbb-0000-4000-8000-000000000001', 'https://exemplo.com/artigo', 'Um artigo') $$,
  'duas pessoas podem guardar o mesmo endereço'
);

set local role anon;
select throws_ok('select * from public.saved_links', '42501', null, 'sem sessão não há acesso');

select * from finish();
rollback;
