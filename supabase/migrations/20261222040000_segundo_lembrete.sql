
-- Segundo lembrete: cada tarefa ou evento pode avisar duas vezes (ex.: 1 dia e 10 minutos antes).
--
-- O segundo fica em remind_before_2, ao lado do primeiro, para o app antigo e a fila offline
-- continuarem valendo. Em private.reminders cada aviso tem a sua linha (slot 1 ou 2), com
-- hora, envio e novas tentativas próprias. Dois iguais contam como um.

alter table public.tasks
  add column remind_before_2 int check (remind_before_2 between 0 and 43200);
alter table public.events
  add column remind_before_2 int check (remind_before_2 between 0 and 43200);

comment on column public.tasks.remind_before_2 is
  'Segundo lembrete, com a mesma conta de remind_before. Nulo = só um.';
comment on column public.events.remind_before_2 is
  'Segundo lembrete, com a mesma conta de remind_before. Nulo = só um.';

alter table private.reminders
  add column slot smallint not null default 1 check (slot in (1, 2));
alter table private.reminders drop constraint reminders_pkey;
alter table private.reminders add primary key (source_type, source_id, slot);

-- Hora do aviso -------------------------------------------------------------------

/* Prazo sem hora guarda o dia em UTC (como o app lê). */
create function private.task_fire_at(p_task public.tasks, p_before int)
returns timestamptz
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when p_before is null or p_task.due_at is null
      or p_task.deleted_at is not null or p_task.completed_at is not null then null
    when p_task.has_time then p_task.due_at - make_interval(mins => p_before)
    else (((p_task.due_at at time zone 'UTC')::date + time '09:00')
          at time zone private.time_zone_of(p_task.user_id)) - make_interval(mins => p_before)
  end;
$$;

create function private.event_fire_at(p_event public.events, p_before int)
returns timestamptz
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when p_before is null or p_event.deleted_at is not null then null
    when p_event.recurrence is not null then
      private.event_next_start(p_event, now() - interval '1 minute' + make_interval(mins => p_before))
      - make_interval(mins => p_before)
    when not p_event.all_day then p_event.starts_at - make_interval(mins => p_before)
    else ((p_event.starts_on + time '09:00')
          at time zone private.time_zone_of(p_event.user_id)) - make_interval(mins => p_before)
  end;
$$;

-- Hora nova rearma o aviso; hora que já passou nasce como enviada, para não avisar atrasado.
create function private.set_reminder(p_user uuid, p_type text, p_id uuid, p_slot int, p_fire timestamptz)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_fire is null then
    delete from private.reminders where source_type = p_type and source_id = p_id and slot = p_slot;
    return;
  end if;
  insert into private.reminders as r (user_id, source_type, source_id, slot, fire_at, sent_at)
  values (p_user, p_type, p_id, p_slot, p_fire,
          case when p_fire < now() - interval '1 minute' then now() end)
  on conflict (source_type, source_id, slot) do update
    set fire_at = excluded.fire_at, sent_at = excluded.sent_at, attempts = 0
    where r.fire_at is distinct from excluded.fire_at;
end;
$$;

create function private.set_task_reminders(p_task public.tasks)
returns void
language sql
security definer
set search_path = ''
as $$
  select private.set_reminder(p_task.user_id, 'task', p_task.id, 1,
           private.task_fire_at(p_task, p_task.remind_before)),
         private.set_reminder(p_task.user_id, 'task', p_task.id, 2,
           private.task_fire_at(p_task, nullif(p_task.remind_before_2, p_task.remind_before)));
$$;

create function private.set_event_reminders(p_event public.events)
returns void
language sql
security definer
set search_path = ''
as $$
  select private.set_reminder(p_event.user_id, 'event', p_event.id, 1,
           private.event_fire_at(p_event, p_event.remind_before)),
         private.set_reminder(p_event.user_id, 'event', p_event.id, 2,
           private.event_fire_at(p_event, nullif(p_event.remind_before_2, p_event.remind_before)));
$$;

create or replace function private.reminder_on_task_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    delete from private.reminders where source_type = 'task' and source_id = old.id;
  else
    perform private.set_task_reminders(new);
  end if;
  return null;
end;
$$;

create or replace function private.reminder_on_event_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    delete from private.reminders where source_type = 'event' and source_id = old.id;
  else
    perform private.set_event_reminders(new);
  end if;
  return null;
end;
$$;

create or replace function private.reminder_on_timezone_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.timezone is distinct from old.timezone then
    perform private.set_task_reminders(t)
       from public.tasks t
      where t.user_id = new.id and not t.has_time
        and (t.remind_before is not null or t.remind_before_2 is not null);
    perform private.set_event_reminders(e)
       from public.events e
      where e.user_id = new.id and (e.all_day or e.recurrence is not null)
        and (e.remind_before is not null or e.remind_before_2 is not null);
  end if;
  return null;
end;
$$;

drop trigger tasks_reminder on public.tasks;
create trigger tasks_reminder
  after insert or delete
     or update of due_at, has_time, remind_before, remind_before_2, completed_at, deleted_at
  on public.tasks
  for each row execute function private.reminder_on_task_change();

drop trigger events_reminder on public.events;
create trigger events_reminder
  after insert or delete
     or update of all_day, starts_at, starts_on, remind_before, remind_before_2, deleted_at,
                  recurrence, recurrence_until, recurrence_skip
  on public.events
  for each row execute function private.reminder_on_event_change();

-- Depois de avisar (ou de perder a hora), a série arma a próxima ocorrência. Cada aviso tem o
-- seu tempo: o de 1 dia antes já pode ir para a semana que vem com o de 10 minutos por enviar.
create or replace function private.reminders_rearm()
returns void
language sql
security definer
set search_path = ''
as $$
  select private.set_reminder(e.user_id, 'event', e.id, r.slot, private.event_fire_at(
           e, case r.slot when 1 then e.remind_before else e.remind_before_2 end))
    from private.reminders r
    join public.events e on e.id = r.source_id
   where r.source_type = 'event' and e.recurrence is not null
     and (r.sent_at < now() - interval '5 minutes' or r.fire_at < now() - interval '1 hour');
$$;

drop function private.set_reminder(uuid, text, uuid, timestamptz);
drop function private.task_fire_at(public.tasks);
drop function private.event_fire_at(public.events);

-- Servidor ------------------------------------------------------------------------

-- O horário do evento sai do aviso: numa série, é o da ocorrência, não o da primeira.
create or replace function public.reminders_claim(p_limit int default 100)
returns jsonb
language sql
security definer
set search_path = ''
as $$
  with due as (
    select source_type, source_id, slot from private.reminders
     where sent_at is null and fire_at <= now() and fire_at > now() - interval '1 hour'
     order by fire_at
     limit least(p_limit, 500)
     for update skip locked
  ), claimed as (
    update private.reminders r
       set sent_at = now(), attempts = r.attempts + 1
      from due
     where r.source_type = due.source_type and r.source_id = due.source_id and r.slot = due.slot
    returning r.*
  ), items as (
    select c.*, t.title as task_title, t.due_at, t.has_time, e.title as event_title, e.all_day,
           c.fire_at + make_interval(
             mins => case c.slot when 1 then e.remind_before else e.remind_before_2 end) as event_start,
           private.time_zone_of(c.user_id) as zone
      from claimed c
      left join public.tasks t on c.source_type = 'task' and t.id = c.source_id
      left join public.events e on c.source_type = 'event' and e.id = c.source_id
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'source_type', i.source_type,
    'source_id', i.source_id,
    'slot', i.slot,
    'title', coalesce(i.task_title, i.event_title),
    'at', case when i.source_type = 'task' then i.due_at else i.event_start end,
    'day', case when i.source_type = 'task' then (i.due_at at time zone 'UTC')::date
                else (i.event_start at time zone i.zone)::date end,
    'timed', case when i.source_type = 'task' then i.has_time else not i.all_day end,
    'time_zone', i.zone,
    'devices', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', s.id, 'endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth)), '[]'::jsonb)
      from public.push_subscriptions s where s.user_id = i.user_id)
  ) order by i.fire_at), '[]'::jsonb)
  from items i;
$$;

-- Nenhum aparelho recebeu por falha passageira: tenta de novo no próximo minuto, até 3 vezes.
drop function public.reminders_release(text, uuid);
create function public.reminders_release(p_type text, p_id uuid, p_slot int default 1)
returns void
language sql
security definer
set search_path = ''
as $$
  update private.reminders set sent_at = null
   where source_type = p_type and source_id = p_id and slot = p_slot and attempts < 3;
$$;

revoke execute on function public.reminders_release(text, uuid, int) from public, anon, authenticated;
grant execute on function public.reminders_release(text, uuid, int) to service_role;
revoke execute on all functions in schema private from public, anon, authenticated;
