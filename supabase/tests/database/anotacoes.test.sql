-- Anotações, pastas e vínculos: RLS, chaves do mesmo dono e sync_note_links.
begin;
create extension if not exists pgtap with schema extensions;

select plan(15);

insert into auth.users (id, instance_id, aud, role, email)
values
  ('a0000000-0000-4000-8000-00000000000a', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'ana@exemplo.test'),
  ('b0000000-0000-4000-8000-00000000000b', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'bia@exemplo.test');

insert into public.workspaces (id, user_id, name) values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-00000000000a', 'Trabalho da Ana'),
  ('aaaaaaaa-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-00000000000a', 'Pessoal da Ana'),
  ('bbbbbbbb-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-00000000000b', 'Pessoal da Bia');

insert into public.notes (id, user_id, workspace_id, title) values
  ('bbbbbbbb-4444-4000-8000-000000000001', 'b0000000-0000-4000-8000-00000000000b', 'bbbbbbbb-0000-4000-8000-000000000001', 'Nota da Bia');

set local role authenticated;
set local request.jwt.claims to '{"sub": "a0000000-0000-4000-8000-00000000000a", "role": "authenticated"}';

select lives_ok(
  $$ insert into public.note_folders (id, workspace_id, name)
     values ('aaaaaaaa-5555-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000001', 'Reuniões') $$,
  'cria pasta no próprio espaço'
);
select lives_ok(
  $$ insert into public.notes (id, workspace_id, folder_id, title, content, tags)
     values ('aaaaaaaa-4444-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000001',
             'aaaaaaaa-5555-4000-8000-000000000001', 'Ata', '## Objetivo', '{reunião}') $$,
  'cria nota na pasta'
);
select is((select count(*)::int from public.notes), 1, 'não vê notas de outra pessoa');
select throws_ok(
  $$ insert into public.notes (workspace_id, title) values ('bbbbbbbb-0000-4000-8000-000000000001', 'Intrusa') $$,
  '23503', null, 'não cria nota no espaço de outra pessoa'
);
select throws_ok(
  $$ insert into public.notes (workspace_id, folder_id, title)
     values ('aaaaaaaa-0000-4000-8000-000000000002', 'aaaaaaaa-5555-4000-8000-000000000001', 'Fora') $$,
  '23503', null, 'a pasta precisa ser do mesmo espaço da nota'
);

insert into public.tasks (id, workspace_id, title)
values ('aaaaaaaa-1111-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000001', 'Revisar proposta');
insert into public.notes (id, workspace_id, title)
values ('aaaaaaaa-4444-4000-8000-000000000002', 'aaaaaaaa-0000-4000-8000-000000000001', 'Outra nota');

select lives_ok(
  $$ select public.sync_note_links('aaaaaaaa-4444-4000-8000-000000000001',
       '[{"type":"task","id":"aaaaaaaa-1111-4000-8000-000000000001"},
         {"type":"note","id":"aaaaaaaa-4444-4000-8000-000000000002"},
         {"type":"note","id":"aaaaaaaa-4444-4000-8000-000000000001"},
         {"type":"task","id":"aaaaaaaa-1111-4000-8000-000000000001"}]') $$,
  'sincroniza vínculos da nota'
);
select is((select count(*)::int from public.entity_links), 2, 'sem duplicata e sem vínculo para si mesma');
select is(
  (select user_id::text from public.entity_links limit 1),
  'a0000000-0000-4000-8000-00000000000a', 'vínculo é do dono'
);
select lives_ok(
  $$ select public.sync_note_links('aaaaaaaa-4444-4000-8000-000000000001',
       '[{"type":"task","id":"aaaaaaaa-1111-4000-8000-000000000001"}]') $$,
  'sincroniza de novo com menos vínculos'
);
select is(
  (select array_agg(target_type) from public.entity_links), array['task'], 'vínculo que saiu do texto some'
);
select throws_ok(
  $$ select public.sync_note_links('bbbbbbbb-4444-4000-8000-000000000001', '[]') $$,
  'P0002', null, 'não mexe nos vínculos da nota de outra pessoa'
);
select throws_ok(
  $$ insert into public.entity_links (source_type, source_id, target_type, target_id)
     values ('note', gen_random_uuid(), 'evento', gen_random_uuid()) $$,
  '23514', null, 'tipo de alvo desconhecido é recusado'
);

-- Espaço com nota não vai para a lixeira.
update public.tasks set status = 'done', completed_at = now();
select throws_ok(
  $$ update public.workspaces set deleted_at = now() where id = 'aaaaaaaa-0000-4000-8000-000000000001' $$,
  'P0001', 'espaço com itens ativos', 'espaço com nota não vai para a lixeira'
);
update public.notes set deleted_at = now();
select lives_ok(
  $$ update public.workspaces set deleted_at = now() where id = 'aaaaaaaa-0000-4000-8000-000000000001' $$,
  'com as notas na lixeira, o espaço pode ir para a lixeira'
);

set local role anon;
select throws_ok($$ select * from public.notes $$, '42501', null, 'anônimo não lê notas');

select * from finish();
rollback;
