-- Layout do dashboard: RLS, uma linha por faixa e save_widget_layout.
begin;
create extension if not exists pgtap with schema extensions;

select plan(9);

insert into auth.users (id, instance_id, aud, role, email)
values
  ('a0000000-0000-4000-8000-00000000000a', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'ana@exemplo.test'),
  ('b0000000-0000-4000-8000-00000000000b', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'bia@exemplo.test');

insert into public.widget_layouts (user_id, breakpoint, widgets) values
  ('b0000000-0000-4000-8000-00000000000b', 'desktop', '[{"id": "notas", "hidden": true}]');

set local role authenticated;
set local request.jwt.claims to '{"sub": "a0000000-0000-4000-8000-00000000000a", "role": "authenticated"}';

select is(
  (select count(*) from public.widget_layouts)::int, 0,
  'não vê o layout de outra pessoa'
);

select lives_ok(
  $$ select public.save_widget_layout('desktop', '[{"id": "tarefas", "hidden": false}, {"id": "notas", "hidden": true}]') $$,
  'grava o layout do computador'
);
select lives_ok(
  $$ select public.save_widget_layout('mobile', '[{"id": "notas", "hidden": false}]') $$,
  'grava o layout do celular à parte'
);
select lives_ok(
  $$ select public.save_widget_layout('desktop', '[{"id": "notas", "hidden": false}, {"id": "tarefas", "hidden": true}]') $$,
  'regravar a mesma faixa atualiza'
);
select is(
  (select count(*) from public.widget_layouts)::int, 2,
  'uma linha por faixa'
);
select is(
  (select widgets -> 0 ->> 'id' from public.widget_layouts where breakpoint = 'desktop'), 'notas',
  'a ordem nova vale no computador'
);
select is(
  (select widgets -> 0 ->> 'hidden' from public.widget_layouts where breakpoint = 'mobile'), 'false',
  'o celular não mudou'
);
select throws_ok(
  $$ select public.save_widget_layout('relogio', '[]') $$,
  '23514', null,
  'faixa desconhecida é recusada'
);
select throws_ok(
  $$ select public.save_widget_layout('tablet', '{"id": "notas"}') $$,
  '23514', null,
  'widgets precisa ser uma lista'
);

select * from finish();
rollback;
