-- Eventos recorrentes: conta das ocorrências, lembrete da próxima e envio ao Google.
begin;
create extension if not exists pgtap with schema extensions;

select plan(17);

insert into auth.users (id, instance_id, aud, role, email)
values ('a0000000-0000-4000-8000-00000000000a', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'ana@exemplo.test');
insert into public.workspaces (id, user_id, name) values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-00000000000a', 'Pessoal');

-- Um banco já usado tem linhas de outras contas; o rollback devolve.
delete from private.reminders;
delete from public.events;

create function pg_temp.days(p_rule text, p_start date, p_to date) returns text language sql as $$
  select string_agg(to_char(d, 'MM-DD'), ' ' order by d) from generate_series(p_start, p_to, interval '1 day') d
   where private.rule_occurs(p_rule, p_start, d::date)
$$;

-- Os mesmos casos de src/lib/recurrence.test.ts.
select is(pg_temp.days('FREQ=DAILY;INTERVAL=3', '2026-12-21', '2026-12-31'), '12-21 12-24 12-27 12-30', 'a cada 3 dias');
select is(pg_temp.days('FREQ=WEEKLY;BYDAY=MO,WE', '2026-12-21', '2026-12-31'), '12-21 12-23 12-28 12-30', 'segundas e quartas');
select is(pg_temp.days('FREQ=WEEKLY;INTERVAL=2;BYDAY=MO', '2026-12-21', '2027-01-20'), '12-21 01-04 01-18', 'semana sim, semana não');
select is(pg_temp.days('FREQ=WEEKLY', '2026-12-22', '2027-01-05'), '12-22 12-29 01-05', 'sem dia: o da primeira');
select is(pg_temp.days('FREQ=MONTHLY;BYMONTHDAY=31', '2026-12-31', '2027-04-30'), '12-31 01-31 02-28 03-31 04-30', 'dia 31 vira o último do mês');
select is(pg_temp.days('FREQ=YEARLY', '2028-02-29', '2030-03-05'), '02-29 02-28 02-28', '29 de fevereiro');
select is(pg_temp.days('FREQ=WEEKLY;BYDAY=FR', '2026-12-21', '2026-12-26'), '12-21 12-25', 'o primeiro dia vale mesmo fora da regra');

select throws_ok(
  $$ insert into public.events (user_id, workspace_id, title, starts_at, ends_at, recurrence)
     values ('a0000000-0000-4000-8000-00000000000a', 'aaaaaaaa-0000-4000-8000-000000000001', 'X', now(), now() + interval '1 hour', 'RRULE ruim') $$,
  '23514', null, 'regra malformada não entra');

-- Lembrete: começou há 10 dias, todo dia, na mesma hora de daqui a 30 minutos.
insert into public.events (id, user_id, workspace_id, title, starts_at, ends_at, recurrence, remind_before) values
  ('20000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-00000000000a', 'aaaaaaaa-0000-4000-8000-000000000001',
   'Remédio', now() + interval '30 minutes' - interval '10 days', now() + interval '60 minutes' - interval '10 days', 'FREQ=DAILY', 30);
create function pg_temp.fire() returns timestamptz language sql as
  $$ select fire_at from private.reminders where source_id = '20000000-0000-4000-8000-000000000001' $$;

select is(pg_temp.fire(), now(), 'arma a ocorrência de hoje, não a primeira');
select is(
  (select (r ->> 'at')::timestamptz from jsonb_array_elements(public.reminders_claim()) r),
  now() + interval '30 minutes', 'o aviso leva o horário da ocorrência');

update private.reminders set sent_at = now() - interval '6 minutes', fire_at = now() - interval '6 minutes';
update public.events set starts_at = starts_at - interval '6 minutes', ends_at = ends_at - interval '6 minutes';
update private.reminders set sent_at = now() - interval '6 minutes', fire_at = now() - interval '6 minutes';
select private.reminders_rearm();
select is(pg_temp.fire(), now() - interval '6 minutes' + interval '1 day', 'depois de avisar, arma o dia seguinte');
select is((select sent_at from private.reminders), null, 'e fica pronto para avisar');

update public.events set recurrence_skip = array[((now() + interval '1 day 24 minutes') at time zone 'America/Sao_Paulo')::date];
select is(pg_temp.fire(), now() - interval '6 minutes' + interval '2 days', 'dia pulado não avisa');
update public.events set recurrence_until = ((now() + interval '1 day 24 minutes') at time zone 'America/Sao_Paulo')::date;
select is(pg_temp.fire(), null, 'série encerrada não avisa');

-- Google
select vault.create_secret('token', 'gcal_teste');
insert into private.google_accounts (user_id, google_email, refresh_token_secret_id)
select 'a0000000-0000-4000-8000-00000000000a', 'ana@gmail.test', id from vault.secrets where name = 'gcal_teste';
delete from public.calendar_links;
update public.events set recurrence_until = null;
select is((select status from public.calendar_links), 'pending', 'mudar a série vai para o Google');
delete from public.calendar_links;
select private.gcal_enqueue_all('a0000000-0000-4000-8000-00000000000a');
select is((select count(*)::int from public.calendar_links), 1, 'ao conectar, a série antiga também entra');
update public.events set recurrence_until = current_date - 5;
delete from public.calendar_links;
select private.gcal_enqueue_all('a0000000-0000-4000-8000-00000000000a');
select is((select count(*)::int from public.calendar_links), 0, 'série que já acabou fica de fora');

select * from finish();
rollback;
