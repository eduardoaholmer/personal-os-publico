-- Segundo lembrete: hora própria, envio próprio e a série de cada um.
begin;
create extension if not exists pgtap with schema extensions;

select plan(18);

insert into auth.users (id, instance_id, aud, role, email) values
  ('a0000000-0000-4000-8000-00000000000a', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'ana@exemplo.test');
insert into public.workspaces (id, user_id, name) values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-00000000000a', 'Pessoal da Ana');

create function pg_temp.fires(p_id uuid) returns timestamptz[] language sql as
  $$ select array_agg(fire_at order by slot) from private.reminders where source_id = p_id $$;
create function pg_temp.pending(p_id uuid) returns int[] language sql as
  $$ select array_agg(slot::int order by slot) from private.reminders where source_id = p_id and sent_at is null $$;

set local role authenticated;
set local request.jwt.claims to '{"sub": "a0000000-0000-4000-8000-00000000000a", "role": "authenticated"}';
insert into public.tasks (id, workspace_id, title, due_at, has_time, remind_before, remind_before_2) values
  ('10000000-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000001', 'Dois avisos', '2099-03-10T17:00:00Z', true, 1440, 10),
  ('10000000-0000-4000-8000-000000000002', 'aaaaaaaa-0000-4000-8000-000000000001', 'Iguais', '2099-03-10T17:00:00Z', true, 10, 10),
  ('10000000-0000-4000-8000-000000000003', 'aaaaaaaa-0000-4000-8000-000000000001', 'Um já passou', now() + interval '20 minutes', true, 30, 10);
insert into public.events (id, workspace_id, title, all_day, starts_at, ends_at, remind_before, remind_before_2) values
  ('20000000-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000001', 'Dentista', false, now() + interval '10 minutes', now() + interval '70 minutes', 30, 10);
insert into public.events (id, workspace_id, title, all_day, starts_on, ends_on, remind_before, remind_before_2) values
  ('20000000-0000-4000-8000-000000000002', 'aaaaaaaa-0000-4000-8000-000000000001', 'Viagem', true, '2099-03-12', '2099-03-14', 1440, 0);
select throws_ok($$ update public.tasks set remind_before_2 = -1 where id = '10000000-0000-4000-8000-000000000001' $$, '23514', null, 'recusa minutos negativos');

reset role;
select is(pg_temp.fires('10000000-0000-4000-8000-000000000001'), array['2099-03-09T17:00:00Z', '2099-03-10T16:50:00Z']::timestamptz[], 'cada lembrete tem a sua hora');
select is(pg_temp.fires('10000000-0000-4000-8000-000000000002'), array['2099-03-10T16:50:00Z']::timestamptz[], 'dois iguais avisam uma vez');
select is(pg_temp.pending('10000000-0000-4000-8000-000000000003'), array[2], 'o que já passou não segura o outro');
select is(pg_temp.fires('20000000-0000-4000-8000-000000000002'), array['2099-03-11T12:00:00Z', '2099-03-12T12:00:00Z']::timestamptz[], 'dia inteiro: os dois contam das 9h');

update public.profiles set timezone = 'Europe/Lisbon' where id = 'a0000000-0000-4000-8000-00000000000a';
select is(pg_temp.fires('20000000-0000-4000-8000-000000000002'), array['2099-03-11T09:00:00Z', '2099-03-12T09:00:00Z']::timestamptz[], 'mudar o fuso recalcula os dois');

set local role authenticated;
update public.tasks set due_at = '2099-03-11T17:00:00Z' where id = '10000000-0000-4000-8000-000000000001';
reset role;
select is(pg_temp.fires('10000000-0000-4000-8000-000000000001'), array['2099-03-10T17:00:00Z', '2099-03-11T16:50:00Z']::timestamptz[], 'mudar o horário muda os dois');

set local role authenticated;
update public.tasks set remind_before_2 = null where id = '10000000-0000-4000-8000-000000000001';
reset role;
select is(pg_temp.fires('10000000-0000-4000-8000-000000000001'), array['2099-03-10T17:00:00Z']::timestamptz[], 'tirar o segundo deixa o primeiro');
set local role authenticated;
update public.tasks set status = 'done', completed_at = now() where id = '10000000-0000-4000-8000-000000000002';
update public.tasks set remind_before_2 = 5, status = 'done', completed_at = now() where id = '10000000-0000-4000-8000-000000000001';
reset role;
select is(pg_temp.fires('10000000-0000-4000-8000-000000000001'), null, 'concluir cancela os dois');

-- Reserva: só o segundo do dentista venceu, com o horário do evento.
set local role service_role;
create temp table reservado as select r from jsonb_array_elements(public.reminders_claim()) r;
select is((select jsonb_agg(r ->> 'title') from reservado), '["Dentista"]'::jsonb, 'reserva só o que venceu');
select is((select (r ->> 'slot')::int from reservado), 2, 'diz qual dos dois é');
select is((select (r ->> 'at')::timestamptz from reservado), now() + interval '10 minutes', 'o horário é o do evento, não o do aviso');
select lives_ok($$ select public.reminders_release('event', '20000000-0000-4000-8000-000000000001', 2) $$, 'devolve o segundo');
reset role;
select is(pg_temp.pending('20000000-0000-4000-8000-000000000001'), array[2], 'devolver um não rearma o outro');

-- Série diária: cada lembrete anda no seu tempo.
insert into public.events (id, user_id, workspace_id, title, starts_at, ends_at, recurrence, remind_before, remind_before_2) values
  ('20000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-00000000000a', 'aaaaaaaa-0000-4000-8000-000000000001', 'Remédio',
   now() + interval '20 minutes', now() + interval '30 minutes', 'FREQ=DAILY', 60, 10);
select is(pg_temp.fires('20000000-0000-4000-8000-000000000003'),
  array[now() + interval '1 day' - interval '40 minutes', now() + interval '10 minutes'],
  'o de 1 hora já é de amanhã; o de 10 minutos ainda é de hoje');
update private.reminders set sent_at = now() - interval '10 minutes', fire_at = now() - interval '10 minutes'
 where source_id = '20000000-0000-4000-8000-000000000003' and slot = 2;
select private.reminders_rearm();
select is(pg_temp.fires('20000000-0000-4000-8000-000000000003'),
  array[now() + interval '1 day' - interval '40 minutes', now() + interval '10 minutes'],
  'depois de avisar, só o segundo é armado de novo');

delete from public.events where id = '20000000-0000-4000-8000-000000000003';
select is(pg_temp.fires('20000000-0000-4000-8000-000000000003'), null, 'apagar tira os dois');
set local role authenticated;
select throws_ok($$ select public.reminders_release('event', '20000000-0000-4000-8000-000000000001', 1) $$, '42501', null, 'o app não devolve avisos');

select * from finish();
rollback;
