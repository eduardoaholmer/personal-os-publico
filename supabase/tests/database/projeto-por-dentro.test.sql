-- Decisões e arquivos de projeto: RLS, a escolha entre as opções, o marco do mesmo projeto e o bucket fechado.
begin;
create extension if not exists pgtap with schema extensions;

select plan(27);

insert into auth.users (id, instance_id, aud, role, email)
values
  ('a0000000-0000-4000-8000-00000000000a', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'ana@exemplo.test'),
  ('b0000000-0000-4000-8000-00000000000b', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'bia@exemplo.test');

insert into public.workspaces (id, user_id, name) values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-00000000000a', 'Projetos da Ana'),
  ('bbbbbbbb-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-00000000000b', 'Pessoal da Bia');
insert into public.projects (id, user_id, workspace_id, name) values
  ('aaaaaaaa-2222-4000-8000-000000000001', 'a0000000-0000-4000-8000-00000000000a', 'aaaaaaaa-0000-4000-8000-000000000001', 'Site'),
  ('aaaaaaaa-2222-4000-8000-000000000002', 'a0000000-0000-4000-8000-00000000000a', 'aaaaaaaa-0000-4000-8000-000000000001', 'Livro'),
  ('bbbbbbbb-2222-4000-8000-000000000001', 'b0000000-0000-4000-8000-00000000000b', 'bbbbbbbb-0000-4000-8000-000000000001', 'Projeto da Bia');
insert into public.milestones (id, user_id, project_id, name) values
  ('aaaaaaaa-3333-4000-8000-000000000001', 'a0000000-0000-4000-8000-00000000000a', 'aaaaaaaa-2222-4000-8000-000000000001', 'No ar'),
  ('aaaaaaaa-3333-4000-8000-000000000002', 'a0000000-0000-4000-8000-00000000000a', 'aaaaaaaa-2222-4000-8000-000000000002', 'Capa');
insert into public.project_decisions (id, user_id, project_id, question) values
  ('bbbbbbbb-4444-4000-8000-000000000001', 'b0000000-0000-4000-8000-00000000000b', 'bbbbbbbb-2222-4000-8000-000000000001', 'Dúvida da Bia');
insert into storage.objects (bucket_id, name, owner_id) values
  ('project-files', 'b0000000-0000-4000-8000-00000000000b/bbbbbbbb-5555-4000-8000-000000000001', 'b0000000-0000-4000-8000-00000000000b');

select is((select public from storage.buckets where id = 'project-files'), false, 'o bucket é fechado');
select is((select file_size_limit from storage.buckets where id = 'project-files'), 52428800::bigint, 'até 50 MB por arquivo');

set local role authenticated;
set local request.jwt.claims to '{"sub": "a0000000-0000-4000-8000-00000000000a", "role": "authenticated"}';

-- Decisões
select lives_ok(
  $$ insert into public.project_decisions (id, project_id, question)
     values ('aaaaaaaa-4444-4000-8000-000000000001', 'aaaaaaaa-2222-4000-8000-000000000001', 'Onde hospedar?') $$,
  'a dúvida basta para começar'
);
select is((select count(*)::int from public.project_decisions), 1, 'não vê decisões de outra pessoa');
select throws_ok(
  $$ insert into public.project_decisions (project_id, question) values ('aaaaaaaa-2222-4000-8000-000000000001', '  ') $$,
  '23514', null, 'a dúvida não pode ficar em branco'
);
select throws_ok(
  $$ insert into public.project_decisions (project_id, question) values ('bbbbbbbb-2222-4000-8000-000000000001', 'Intrusa') $$,
  '23503', null, 'não cria decisão no projeto de outra pessoa'
);
select throws_ok(
  $$ insert into public.project_decisions (user_id, project_id, question)
     values ('b0000000-0000-4000-8000-00000000000b', 'bbbbbbbb-2222-4000-8000-000000000001', 'Em nome da Bia') $$,
  '42501', null, 'não cria decisão em nome de outra pessoa'
);
select lives_ok(
  $$ update public.project_decisions set milestone_id = 'aaaaaaaa-3333-4000-8000-000000000001', options = '{Plano grátis,Plano pago}'
      where id = 'aaaaaaaa-4444-4000-8000-000000000001' $$,
  'liga ao marco do projeto e guarda as opções'
);
select throws_ok(
  $$ update public.project_decisions set milestone_id = 'aaaaaaaa-3333-4000-8000-000000000002' $$,
  '23503', null, 'o marco precisa ser do mesmo projeto'
);
select throws_ok(
  $$ update public.project_decisions set choice = 'Servidor próprio', decided_at = now() $$,
  '23514', null, 'só se escolhe uma das opções'
);
select throws_ok(
  $$ update public.project_decisions set choice = 'Plano grátis' $$,
  '23514', null, 'a escolha tem data'
);
select throws_ok(
  $$ update public.project_decisions set decided_at = now() $$,
  '23514', null, 'sem escolha, não está decidida'
);
select lives_ok(
  $$ update public.project_decisions set choice = 'Plano grátis', decided_at = now(), reason = 'O site é leve' $$,
  'decide, com o porquê'
);
select throws_ok(
  $$ update public.project_decisions set options = '{Plano pago}' $$,
  '23514', null, 'a opção escolhida não some da lista'
);
delete from public.milestones where id = 'aaaaaaaa-3333-4000-8000-000000000001';
select is(
  (select milestone_id from public.project_decisions where id = 'aaaaaaaa-4444-4000-8000-000000000001'),
  null, 'sem o marco, a decisão continua no projeto'
);
update public.project_decisions set question = 'Mudada' where id = 'bbbbbbbb-4444-4000-8000-000000000001';
delete from public.project_decisions where id = 'bbbbbbbb-4444-4000-8000-000000000001';

-- Arquivos
select lives_ok(
  $$ insert into public.project_files (id, project_id, name, mime, size_bytes)
     values ('aaaaaaaa-5555-4000-8000-000000000001', 'aaaaaaaa-2222-4000-8000-000000000001', 'Contrato.pdf', 'application/pdf', 400000) $$,
  'guarda o registro do arquivo'
);
select throws_ok(
  $$ insert into public.project_files (id, project_id, name, size_bytes)
     values ('aaaaaaaa-5555-4000-8000-000000000003', 'aaaaaaaa-2222-4000-8000-000000000001', 'Filme.mov', 60000000) $$,
  '23514', null, 'acima de 50 MB não entra'
);
select throws_ok(
  $$ insert into public.project_files (id, project_id, name, size_bytes)
     values ('aaaaaaaa-5555-4000-8000-000000000004', 'bbbbbbbb-2222-4000-8000-000000000001', 'Intruso.pdf', 10) $$,
  '23503', null, 'não põe arquivo no projeto de outra pessoa'
);

-- O conteúdo, no bucket
select lives_ok(
  $$ insert into storage.objects (bucket_id, name)
     values ('project-files', 'a0000000-0000-4000-8000-00000000000a/aaaaaaaa-5555-4000-8000-000000000001') $$,
  'envia para a própria pasta'
);
select throws_ok(
  $$ insert into storage.objects (bucket_id, name)
     values ('project-files', 'b0000000-0000-4000-8000-00000000000b/bbbbbbbb-5555-4000-8000-000000000002') $$,
  '42501', null, 'não envia para a pasta de outra pessoa'
);
select throws_ok(
  $$ insert into storage.objects (bucket_id, name) values ('project-files', 'solto') $$,
  '42501', null, 'não envia fora de uma pasta'
);
select is(
  (select count(*)::int from storage.objects where bucket_id = 'project-files'), 1,
  'só vê os próprios arquivos'
);

-- Sem conta, nada abre
set local role anon;
set local request.jwt.claims to '{"role": "anon"}';
select throws_ok($$ select * from public.project_decisions $$, '42501', null, 'sem conta, não lê decisões');
select throws_ok($$ select * from public.project_files $$, '42501', null, 'sem conta, não lê a lista de arquivos');
select is((select count(*)::int from storage.objects where bucket_id = 'project-files'), 0, 'sem conta, não vê o bucket');

reset role;
select is(
  (select question from public.project_decisions where id = 'bbbbbbbb-4444-4000-8000-000000000001'),
  'Dúvida da Bia', 'a decisão de outra pessoa não muda nem some'
);
-- Só as duas pastas daqui: o banco local pode ter arquivos enviados pelo app.
select is(
  (select count(*)::int from storage.objects
   where bucket_id = 'project-files'
     and split_part(name, '/', 1) in
       ('a0000000-0000-4000-8000-00000000000a', 'b0000000-0000-4000-8000-00000000000b')), 2,
  'os arquivos das duas continuam lá'
);

select * from finish();
rollback;
