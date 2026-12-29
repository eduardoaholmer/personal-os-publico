-- Lembretes: hora do aviso, reserva sem repetir, aparelhos e quem pode chamar o quê.
begin;
create extension if not exists pgtap with schema extensions;

select plan(24);

insert into auth.users (id, instance_id, aud, role, email)
values
  ('a0000000-0000-4000-8000-00000000000a', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'ana@exemplo.test'),
  ('b0000000-0000-4000-8000-00000000000b', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'bia@exemplo.test');
insert into public.workspaces (id, user_id, name) values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-00000000000a', 'Pessoal da Ana');

create function pg_temp.fire(p_id uuid) returns timestamptz language sql as
  $$ select fire_at from private.reminders where source_id = p_id $$;
create function pg_temp.sent(p_id uuid) returns boolean language sql as
  $$ select sent_at is not null from private.reminders where source_id = p_id $$;

set local role authenticated;
set local request.jwt.claims to '{"sub": "a0000000-0000-4000-8000-00000000000a", "role": "authenticated"}';

insert into public.tasks (id, workspace_id, title, due_at, has_time, remind_before) values
  ('10000000-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000001', 'Com hora', '2099-03-10T17:00:00Z', true, 30),
  ('10000000-0000-4000-8000-000000000002', 'aaaaaaaa-0000-4000-8000-000000000001', 'Sem hora', '2099-03-10T00:00:00Z', false, 1440),
  ('10000000-0000-4000-8000-000000000003', 'aaaaaaaa-0000-4000-8000-000000000001', 'Sem lembrete', '2099-03-10T17:00:00Z', true, null),
  ('10000000-0000-4000-8000-000000000004', 'aaaaaaaa-0000-4000-8000-000000000001', 'Já passou', now() - interval '2 hours', true, 0);
insert into public.events (id, workspace_id, title, all_day, starts_at, ends_at, remind_before) values
  ('20000000-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000001', 'Dentista', false, now() + interval '10 minutes', now() + interval '70 minutes', 10);
insert into public.events (id, workspace_id, title, all_day, starts_on, ends_on, remind_before) values
  ('20000000-0000-4000-8000-000000000002', 'aaaaaaaa-0000-4000-8000-000000000001', 'Viagem', true, '2099-03-12', '2099-03-14', 0);

reset role;
select is(pg_temp.fire('10000000-0000-4000-8000-000000000001'), '2099-03-10T16:30:00Z'::timestamptz, 'tarefa com hora: minutos antes');
select is(pg_temp.fire('10000000-0000-4000-8000-000000000002'), '2099-03-09T12:00:00Z'::timestamptz, 'tarefa sem hora: 9h do dia, no fuso do perfil');
select is(pg_temp.fire('10000000-0000-4000-8000-000000000003'), null, 'sem lembrete não cria aviso');
select is(pg_temp.sent('10000000-0000-4000-8000-000000000004'), true, 'hora que já passou não avisa atrasado');
select is(pg_temp.fire('20000000-0000-4000-8000-000000000002'), '2099-03-12T12:00:00Z'::timestamptz, 'dia inteiro: 9h do primeiro dia');

set local role authenticated;
update public.tasks set due_at = '2099-03-11T17:00:00Z' where id = '10000000-0000-4000-8000-000000000001';
reset role;
select is(pg_temp.fire('10000000-0000-4000-8000-000000000001'), '2099-03-11T16:30:00Z'::timestamptz, 'mudar o horário muda o aviso');

set local role authenticated;
update public.tasks set status = 'done', completed_at = now() where id = '10000000-0000-4000-8000-000000000001';
reset role;
select is(pg_temp.fire('10000000-0000-4000-8000-000000000001'), null, 'concluir cancela');
set local role authenticated;
update public.tasks set status = 'todo', completed_at = null where id = '10000000-0000-4000-8000-000000000001';
update public.tasks set deleted_at = now() where id = '10000000-0000-4000-8000-000000000002';
reset role;
select isnt(pg_temp.fire('10000000-0000-4000-8000-000000000001'), null, 'reabrir traz de volta');
select is(pg_temp.fire('10000000-0000-4000-8000-000000000002'), null, 'apagar cancela');

update public.profiles set timezone = 'Europe/Lisbon' where id = 'a0000000-0000-4000-8000-00000000000a';
select is(pg_temp.fire('20000000-0000-4000-8000-000000000002'), '2099-03-12T09:00:00Z'::timestamptz, 'mudar o fuso recalcula as 9h');

-- Aparelhos
set local role authenticated;
select lives_ok($$ select public.push_subscribe('https://fcm.googleapis.com/fcm/send/x', 'chave', 'segredo') $$, 'liga um aparelho');
select lives_ok($$ select public.push_subscribe('https://fcm.googleapis.com/fcm/send/x', 'chave2', 'segredo') $$, 'ligar de novo não repete');
select is((select count(*)::int from public.push_subscriptions), 1, 'um aparelho, uma linha');
select throws_ok($$ select public.push_subscribe('http://interno/x', 'c', 's') $$, '23514', null, 'só aceita https');
select throws_ok($$ insert into public.push_subscriptions (endpoint, p256dh, auth) values ('https://a', 'b', 'c') $$, '42501', null, 'o app não insere direto');
select throws_ok($$ select public.reminders_claim() $$, '42501', null, 'o app não reserva avisos');
select throws_ok($$ select public.push_server_keys() $$, '42501', null, 'o app não lê as chaves');

-- Reserva
set local role service_role;
select is(
  (select jsonb_agg(r ->> 'title') from jsonb_array_elements(public.reminders_claim()) r),
  '["Dentista"]'::jsonb, 'reserva só o que venceu');
select is(public.reminders_claim(), '[]'::jsonb, 'reservar de novo não repete');
select lives_ok($$ select public.reminders_release('event', '20000000-0000-4000-8000-000000000001') $$, 'devolve o que falhou');
select is(
  (select r -> 'devices' -> 0 ->> 'p256dh' from jsonb_array_elements(public.reminders_claim()) r),
  'chave2', 'volta na próxima reserva, com os aparelhos do dono');

-- Chaves (um banco já usado tem o seu par; o rollback devolve)
reset role;
delete from vault.secrets where name = 'push_vapid_keys';
set local role service_role;
select is(public.push_server_keys('{"a": 1}'::jsonb), '{"a": 1}'::jsonb, 'guarda o primeiro par');
select is(public.push_server_keys('{"a": 2}'::jsonb), '{"a": 1}'::jsonb, 'o segundo não troca o primeiro');

-- Outra conta
set local role authenticated;
set local request.jwt.claims to '{"sub": "b0000000-0000-4000-8000-00000000000b", "role": "authenticated"}';
select is((select count(*)::int from public.push_subscriptions), 0, 'não vê aparelhos de outra conta');

select * from finish();
rollback;
