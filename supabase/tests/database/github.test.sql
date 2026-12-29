-- GitHub: quem escreve, quem lê, uma leitura por vez, e o PR que só vale dentro do projeto.
begin;
create extension if not exists pgtap with schema extensions;

select plan(41);

-- A volta de hora em hora olha todas as contas: as que as jornadas deixaram no banco local não contam aqui.
delete from public.project_repos;

insert into auth.users (id, instance_id, aud, role, email) values
  ('a0000000-0000-4000-8000-00000000000a', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'ana@exemplo.test'),
  ('b0000000-0000-4000-8000-00000000000b', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'bia@exemplo.test');
insert into public.workspaces (id, user_id, name) values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-00000000000a', 'Casa'),
  ('bbbbbbbb-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-00000000000b', 'Da Bia');
insert into public.projects (id, user_id, workspace_id, name) values
  ('aaaaaaaa-2222-4000-8000-000000000001', 'a0000000-0000-4000-8000-00000000000a', 'aaaaaaaa-0000-4000-8000-000000000001', 'Site'),
  ('aaaaaaaa-2222-4000-8000-000000000002', 'a0000000-0000-4000-8000-00000000000a', 'aaaaaaaa-0000-4000-8000-000000000001', 'Loja'),
  ('bbbbbbbb-2222-4000-8000-000000000001', 'b0000000-0000-4000-8000-00000000000b', 'bbbbbbbb-0000-4000-8000-000000000001', 'Da Bia');

create function pg_temp.repo(p_id bigint) returns jsonb language sql as
  $$ select jsonb_build_object('repo_id', p_id, 'node_id', 'R_' || p_id, 'full_name', 'ana/repo' || p_id, 'is_private', true) $$;
create function pg_temp.shot(p_name text) returns jsonb language sql as
  $$ select jsonb_build_object('full_name', p_name, 'is_private', true, 'branch', 'main', 'site_url', 'https://site.test',
       'environment', 'Production', 'releases', '[{"id": 1}]'::jsonb, 'ahead', '[]'::jsonb, 'pulls', '[]'::jsonb,
       'merged', '[]'::jsonb, 'history', '{}'::jsonb, 'moved_at', '2026-12-27T21:20:00Z') $$;

-- O app registrado -------------------------------------------------------------------

select lives_ok(
  $$ select public.github_save_app('a0000000-0000-4000-8000-00000000000a', 'aaaaaaaa-9999-4000-8000-000000000001',
       '{"app_id": 7, "slug": "personal-os-ana", "html_url": "https://github.com/settings/apps/personal-os-ana"}',
       'chave-de-teste', 'segredo-de-teste') $$,
  'guarda o app');
select is(
  public.github_app(p_id => 'aaaaaaaa-9999-4000-8000-000000000001') ->> 'key', 'chave-de-teste',
  'o servidor acha a chave pelo id do aviso');
select is(
  public.github_app(p_user => 'a0000000-0000-4000-8000-00000000000a') ->> 'hook_secret', 'segredo-de-teste',
  'e pela pessoa');
select is(public.github_app(p_user => 'b0000000-0000-4000-8000-00000000000b'), null, 'cada pessoa tem o seu');
select is(
  (select count(*)::int from private.github_apps where to_jsonb(github_apps)::text like '%chave-de-teste%'), 0,
  'a chave não fica na tabela');

-- Ligar um repositório ------------------------------------------------------------------

select throws_ok(
  $$ select public.github_link('a0000000-0000-4000-8000-00000000000a', 'bbbbbbbb-2222-4000-8000-000000000001', pg_temp.repo(1)) $$,
  'P0002', null, 'não liga em projeto de outra pessoa');
select lives_ok(
  $$ select public.github_link('a0000000-0000-4000-8000-00000000000a', 'aaaaaaaa-2222-4000-8000-000000000001', pg_temp.repo(1)) $$,
  'liga no próprio projeto');
select is((select count(*)::int from public.github_claim('a0000000-0000-4000-8000-00000000000a')), 0,
  'sem instalação, não há o que ler');
select public.github_set_installation('a0000000-0000-4000-8000-00000000000a', 55, 'ana');

-- Uma leitura por vez ---------------------------------------------------------------------

create temp table claimed as select * from public.github_claim('a0000000-0000-4000-8000-00000000000a');
select is((select node_id from claimed), 'R_1', 'reserva o repositório');
select is((select count(*)::int from public.github_claim('a0000000-0000-4000-8000-00000000000a', p_repo => 1)), 0,
  'com uma leitura em curso, a segunda espera');
create temp table again as
  select public.github_save((select id from claimed), (select claim from claimed), pg_temp.shot('ana/novo-nome')) as claim;
select isnt((select claim from again), null, 'e o aviso que chegou no meio pede outra leitura');
select is(public.github_save((select id from claimed), (select claim from again), pg_temp.shot('ana/novo-nome')), null,
  'sem aviso no meio, acabou');
select is(public.github_save((select id from claimed), (select claim from claimed), pg_temp.shot('ana/velho')), null,
  'uma reserva vencida não grava');
select is((select full_name from public.project_repos where repo_id = 1), 'ana/novo-nome', 'o nome acompanha o GitHub');
select is(
  (select count(*)::int from public.github_claim('a0000000-0000-4000-8000-00000000000a', p_min_age => 60)), 0,
  'lido agora há pouco: não lê de novo');
select is((select count(*)::int from public.github_claim(p_min_age => 3000)), 0, 'nem na volta de hora em hora');
update public.project_repos set read_at = now() - interval '2 hours';
create temp table hourly as select * from public.github_claim(p_min_age => 3000);
select is((select count(*)::int from hourly), 1, 'a volta de hora em hora pega o que ficou para trás');
select public.github_release((select id from hourly), (select claim from hourly), true);
select isnt((select lost_at from public.project_repos where repo_id = 1), null, 'acesso perdido fica marcado');
select is((select full_name from public.project_repos where repo_id = 1), 'ana/novo-nome', 'e o último retrato continua');
select is((select count(*)::int from public.github_claim(p_min_age => 3000)), 0, 'a volta não insiste no que se perdeu');
select throws_ok(
  $$ update public.project_repos set site_url = 'javascript:alert(1)' where repo_id = 1 $$, '23514', null,
  'endereço do site só http ou https');

-- O PR da tarefa -----------------------------------------------------------------------------

insert into public.tasks (id, user_id, workspace_id, project_id, title, pull_number, pull_answered) values
  ('aaaaaaaa-1111-4000-8000-000000000001', 'a0000000-0000-4000-8000-00000000000a', 'aaaaaaaa-0000-4000-8000-000000000001', 'aaaaaaaa-2222-4000-8000-000000000001', 'Fica', 31, true),
  ('aaaaaaaa-1111-4000-8000-000000000002', 'a0000000-0000-4000-8000-00000000000a', 'aaaaaaaa-0000-4000-8000-000000000001', 'aaaaaaaa-2222-4000-8000-000000000001', 'Muda de projeto', 32, true),
  ('aaaaaaaa-1111-4000-8000-000000000003', 'a0000000-0000-4000-8000-00000000000a', 'aaaaaaaa-0000-4000-8000-000000000001', 'aaaaaaaa-2222-4000-8000-000000000002', 'De outro projeto', 31, false);
update public.tasks set title = 'Fica aqui' where id = 'aaaaaaaa-1111-4000-8000-000000000001';
select is((select pull_number from public.tasks where title = 'Fica aqui'), 31, 'mudar o nome não desliga o PR');
update public.tasks set project_id = 'aaaaaaaa-2222-4000-8000-000000000002' where title = 'Muda de projeto';
select is((select row(pull_number, pull_answered)::text from public.tasks where title = 'Muda de projeto'), '(,f)',
  'em outro projeto o número seria outro PR');
select throws_ok($$ update public.tasks set pull_number = 0 where title = 'Fica aqui' $$, '23514', null, 'PR começa no 1');

select public.github_link('a0000000-0000-4000-8000-00000000000a', 'aaaaaaaa-2222-4000-8000-000000000001', pg_temp.repo(1));
select is((select row(lost_at, pull_number)::text from public.project_repos r join public.tasks t using (project_id) where t.title = 'Fica aqui'),
  '(,31)', 'ligar o mesmo de novo recupera o acesso e não perde nada');
select public.github_link('a0000000-0000-4000-8000-00000000000a', 'aaaaaaaa-2222-4000-8000-000000000001', pg_temp.repo(2));
select is((select row(repo_id, read_at)::text from public.project_repos where project_id = 'aaaaaaaa-2222-4000-8000-000000000001'), '(2,)',
  'trocar de repositório começa do zero');
select is((select pull_number from public.tasks where title = 'Fica aqui'), null, 'e solta os PRs das tarefas');
select is((select pull_number from public.tasks where title = 'De outro projeto'), 31, 'só as deste projeto');

-- Pelo app -----------------------------------------------------------------------------------------

set local role authenticated;
set local request.jwt.claims to '{"sub": "a0000000-0000-4000-8000-00000000000a", "role": "authenticated"}';
select is((select count(*)::int from public.project_repos), 1, 'a pessoa vê o próprio repositório');
select throws_ok($$ update public.project_repos set full_name = 'x' $$, '42501', null, 'mas não escreve nele');
select is(public.github_status(),
  '{"connected": true, "account": "ana", "app_url": "https://github.com/settings/apps/personal-os-ana"}'::jsonb,
  'sabe se está conectado, sem ver a chave');
select throws_ok($$ select public.github_app(p_user => 'a0000000-0000-4000-8000-00000000000a') $$, '42501', null,
  'a chave é só do servidor');
select throws_ok($$ select public.github_claim() $$, '42501', null, 'a leitura também');

set local request.jwt.claims to '{"sub": "b0000000-0000-4000-8000-00000000000b", "role": "authenticated"}';
select is((select count(*)::int from public.project_repos), 0, 'outra pessoa não vê');
select is((public.github_status() ->> 'connected')::boolean, false, 'nem herda a conexão');
select public.github_unlink('aaaaaaaa-2222-4000-8000-000000000001');

set local request.jwt.claims to '{"sub": "a0000000-0000-4000-8000-00000000000a", "role": "authenticated", "client_id": "c0000000-0000-4000-8000-00000000000c"}';
select is((select count(*)::int from public.project_repos), 1, 'o conector lê; e a outra pessoa não desligou nada');
select throws_ok($$ select public.github_status() $$, '42501', null, 'o conector não vê a conexão');
select throws_ok($$ select public.github_unlink('aaaaaaaa-2222-4000-8000-000000000001') $$, '42501', null, 'nem desliga');

set local request.jwt.claims to '{"sub": "a0000000-0000-4000-8000-00000000000a", "role": "authenticated"}';
select public.github_unlink('aaaaaaaa-2222-4000-8000-000000000001');
select is((select count(*)::int from public.project_repos), 0, 'a dona desliga');
reset role;

-- Sair ---------------------------------------------------------------------------------------------------

select public.github_link('a0000000-0000-4000-8000-00000000000a', 'aaaaaaaa-2222-4000-8000-000000000002', pg_temp.repo(3));
select public.github_forget_app('a0000000-0000-4000-8000-00000000000a');
select is(
  (select count(*)::int from vault.secrets where name like 'github_%aaaaaaaa-9999-4000-8000-000000000001'), 0,
  'esquecer o app apaga as chaves');
select isnt((select lost_at from public.project_repos where repo_id = 3), null, 'e o repositório fica sem acesso');

select * from finish();
rollback;
