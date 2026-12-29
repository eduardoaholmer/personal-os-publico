-- Eventos recorrentes: a série é um registro só. A regra (RRULE simples), o último dia e
-- os dias pulados ficam na linha; as ocorrências são calculadas no app, aqui (lembrete) e
-- no Google (que recebe a série, não cópias).

alter table public.events
  add column recurrence text check (
    recurrence ~ '^FREQ=(DAILY|WEEKLY|MONTHLY|YEARLY)(;[A-Z]+=[A-Z0-9,]+)*$' and length(recurrence) <= 200),
  add column recurrence_until date,
  add column recurrence_skip date[] not null default '{}';

comment on column public.events.recurrence is 'RRULE sem UNTIL. Nulo = não se repete.';
comment on column public.events.recurrence_until is 'Último dia em que a série pode acontecer (inclusive).';
comment on column public.events.recurrence_skip is 'Dias da série que não acontecem: apagados ou mudados sozinhos.';

-- Ocorrências -------------------------------------------------------------------

-- A mesma conta de occursOn() em src/lib/recurrence.ts: mudou lá, muda aqui.
create function private.rule_occurs(p_rule text, p_start date, p_day date)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_freq text := substring(p_rule from 'FREQ=([A-Z]+)');
  v_interval int := greatest(coalesce(substring(p_rule from 'INTERVAL=([0-9]+)')::int, 1), 1);
  v_days text[] := string_to_array(substring(p_rule from 'BYDAY=([A-Z,]+)'), ',');
  v_wanted int := coalesce(substring(p_rule from 'BYMONTHDAY=([0-9]+)')::int, extract(day from p_start)::int);
  v_months int;
  v_last int := extract(day from (date_trunc('month', p_day::timestamp) + interval '1 month - 1 day'))::int;
begin
  if p_day < p_start then return false; end if;
  -- O primeiro dia sempre vale, mesmo fora da regra (como no Google).
  if p_day = p_start then return true; end if;
  v_months := (extract(year from p_day)::int * 12 + extract(month from p_day)::int)
            - (extract(year from p_start)::int * 12 + extract(month from p_start)::int);
  case v_freq
    when 'DAILY' then
      return (p_day - p_start) % v_interval = 0;
    when 'WEEKLY' then
      return ((date_trunc('week', p_day::timestamp)::date - date_trunc('week', p_start::timestamp)::date) / 7) % v_interval = 0
        and case when v_days is null
              then extract(dow from p_day) = extract(dow from p_start)
              else (array['SU','MO','TU','WE','TH','FR','SA'])[extract(dow from p_day)::int + 1] = any (v_days)
            end;
    when 'MONTHLY' then
      return v_months % v_interval = 0 and extract(day from p_day)::int = least(v_wanted, v_last);
    when 'YEARLY' then
      return v_months % (12 * v_interval) = 0
        and extract(day from p_day)::int = least(extract(day from p_start)::int, v_last);
    else
      return false;
  end case;
end;
$$;

-- Próximo começo depois de p_after. Dia inteiro conta às 9h, como o lembrete.
create function private.event_next_start(p_event public.events, p_after timestamptz)
returns timestamptz
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_zone text := private.time_zone_of(p_event.user_id);
  v_first date;
  v_time time;
  v_day date;
  v_start timestamptz;
begin
  if p_event.all_day then
    v_first := p_event.starts_on;
    v_time := time '09:00';
  else
    v_first := (p_event.starts_at at time zone v_zone)::date;
    v_time := (p_event.starts_at at time zone v_zone)::time;
  end if;
  v_day := greatest(v_first, (p_after at time zone v_zone)::date);
  -- Quatro anos cobrem qualquer regra que o app cria.
  for i in 0..1500 loop
    exit when v_day > p_event.recurrence_until;
    if private.rule_occurs(p_event.recurrence, v_first, v_day)
       and not (v_day = any (p_event.recurrence_skip)) then
      v_start := (v_day + v_time) at time zone v_zone;
      if v_start > p_after then
        return v_start;
      end if;
    end if;
    v_day := v_day + 1;
  end loop;
  return null;
end;
$$;

-- Lembretes ---------------------------------------------------------------------

create or replace function private.event_fire_at(p_event public.events)
returns timestamptz
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when p_event.remind_before is null or p_event.deleted_at is not null then null
    when p_event.recurrence is not null then
      private.event_next_start(
        p_event, now() - interval '1 minute' + make_interval(mins => p_event.remind_before))
      - make_interval(mins => p_event.remind_before)
    when not p_event.all_day then p_event.starts_at - make_interval(mins => p_event.remind_before)
    else ((p_event.starts_on + time '09:00')
          at time zone private.time_zone_of(p_event.user_id)) - make_interval(mins => p_event.remind_before)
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
    perform private.set_reminder(t.user_id, 'task', t.id, private.task_fire_at(t))
       from public.tasks t
      where t.user_id = new.id and t.remind_before is not null and not t.has_time;
    perform private.set_reminder(e.user_id, 'event', e.id, private.event_fire_at(e))
       from public.events e
      where e.user_id = new.id and e.remind_before is not null
        and (e.all_day or e.recurrence is not null);
  end if;
  return null;
end;
$$;

drop trigger events_reminder on public.events;
create trigger events_reminder
  after insert or delete
     or update of all_day, starts_at, starts_on, remind_before, deleted_at,
                  recurrence, recurrence_until, recurrence_skip
  on public.events
  for each row execute function private.reminder_on_event_change();

-- Depois de avisar (ou de perder a hora), a série arma a próxima ocorrência.
create function private.reminders_rearm()
returns void
language sql
security definer
set search_path = ''
as $$
  select private.set_reminder(e.user_id, 'event', e.id, private.event_fire_at(e))
    from private.reminders r
    join public.events e on e.id = r.source_id
   where r.source_type = 'event' and e.recurrence is not null
     and (r.sent_at < now() - interval '5 minutes' or r.fire_at < now() - interval '1 hour');
$$;

create or replace function private.reminders_tick()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_url text;
  v_secret text;
begin
  perform private.reminders_rearm();
  if not exists (
    select 1 from private.reminders
     where sent_at is null and fire_at <= now() and fire_at > now() - interval '1 hour'
  ) then
    return;
  end if;
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'calendar_sync_url';
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'calendar_sync_secret';
  if v_url is null or v_secret is null then
    return;
  end if;
  perform net.http_post(
    url := regexp_replace(v_url, '/calendar-sync/?$', '/reminders'),
    body := '{"action": "tick"}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-sync-secret', v_secret),
    timeout_milliseconds := 5000
  );
end;
$$;

-- O horário do evento sai do aviso: numa série, é o da ocorrência, não o da primeira.
create or replace function public.reminders_claim(p_limit int default 100)
returns jsonb
language sql
security definer
set search_path = ''
as $$
  with due as (
    select source_type, source_id from private.reminders
     where sent_at is null and fire_at <= now() and fire_at > now() - interval '1 hour'
     order by fire_at
     limit least(p_limit, 500)
     for update skip locked
  ), claimed as (
    update private.reminders r
       set sent_at = now(), attempts = r.attempts + 1
      from due
     where r.source_type = due.source_type and r.source_id = due.source_id
    returning r.*
  ), items as (
    select c.*, t.title as task_title, t.due_at, t.has_time, e.title as event_title, e.all_day,
           c.fire_at + make_interval(mins => e.remind_before) as event_start,
           private.time_zone_of(c.user_id) as zone
      from claimed c
      left join public.tasks t on c.source_type = 'task' and t.id = c.source_id
      left join public.events e on c.source_type = 'event' and e.id = c.source_id
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'source_type', i.source_type,
    'source_id', i.source_id,
    'title', coalesce(i.task_title, i.event_title),
    'at', case when i.source_type = 'task' then i.due_at else i.event_start end,
    'day', case when i.source_type = 'task' then (i.due_at at time zone 'UTC')::date
                else (i.event_start at time zone i.zone)::date end,
    'timed', case when i.source_type = 'task' then i.has_time else not i.all_day end,
    'time_zone', i.zone,
    'devices', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', s.id, 'endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth)), '[]'::jsonb)
      from public.push_subscriptions s where s.user_id = i.user_id)
  )), '[]'::jsonb)
  from items i;
$$;

-- Google Agenda -------------------------------------------------------------------

drop trigger events_gcal on public.events;
create trigger events_gcal
  after insert or delete
     or update of title, all_day, starts_at, ends_at, starts_on, ends_on, location, notes, deleted_at,
                  recurrence, recurrence_until, recurrence_skip
  on public.events
  for each row execute function private.gcal_on_event_change();

create or replace function private.gcal_enqueue_all(p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_since timestamptz := now() - interval '1 day';
  v_task public.tasks;
  v_event public.events;
begin
  if not private.gcal_connected(p_user) then
    return;
  end if;
  for v_task in
    select * from public.tasks where user_id = p_user and due_at >= v_since
  loop
    perform private.gcal_enqueue(p_user, 'task', v_task.id, private.gcal_task_wanted(v_task));
  end loop;
  for v_event in
    select * from public.events
     where user_id = p_user
       and (ends_at >= v_since or ends_on >= (v_since at time zone 'UTC')::date
            or (recurrence is not null
                and coalesce(recurrence_until, 'infinity'::date) >= (v_since at time zone 'UTC')::date))
  loop
    -- Na lixeira: tira do Google o que foi apagado enquanto a conexão estava caída.
    perform private.gcal_enqueue(p_user, 'event', v_event.id, v_event.deleted_at is null);
  end loop;
  perform private.gcal_kick('{"action": "retry"}'::jsonb);
end;
$$;

revoke execute on all functions in schema private from public, anon, authenticated;
