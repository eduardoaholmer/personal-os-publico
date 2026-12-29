-- Lembretes: avisos no aparelho para tarefas e eventos.
--
-- O app grava só quantos minutos antes avisar (remind_before). Um gatilho calcula a hora
-- do aviso e guarda em private.reminders; assim, mudar o horário muda o aviso junto. A
-- cada minuto o pg_cron olha se há aviso vencido e chama a função reminders, que manda o
-- Web Push. As chaves de envio são criadas pela própria função e ficam no Vault.

alter table public.tasks
  add column remind_before int check (remind_before between 0 and 43200);
alter table public.events
  add column remind_before int check (remind_before between 0 and 43200);

comment on column public.tasks.remind_before is
  'Minutos antes do horário; sem hora, conta a partir das 9h do dia. Nulo = sem lembrete.';
comment on column public.events.remind_before is
  'Minutos antes do início; dia inteiro conta a partir das 9h. Nulo = sem lembrete.';

-- Aparelhos ---------------------------------------------------------------------

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  endpoint text not null unique check (endpoint like 'https://%' and length(endpoint) <= 2000),
  p256dh text not null check (length(p256dh) <= 200),
  auth text not null check (length(auth) <= 100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.push_subscriptions is
  'Aparelhos que recebem avisos. Desligar apaga a linha: o endereço não serve para mais nada.';

create index push_subscriptions_user on public.push_subscriptions (user_id);

create trigger push_subscriptions_timestamps
  before insert or update on public.push_subscriptions
  for each row execute function public.set_timestamps();

alter table public.push_subscriptions enable row level security;

create policy "dono lê" on public.push_subscriptions
  for select to authenticated using (user_id = (select auth.uid()));
create policy "dono apaga" on public.push_subscriptions
  for delete to authenticated using (user_id = (select auth.uid()));

revoke all on public.push_subscriptions from anon, authenticated;
grant select, delete on public.push_subscriptions to authenticated;

-- Um aparelho pertence a uma conta: quem liga por último fica com ele.
create function public.push_subscribe(p_endpoint text, p_p256dh text, p_auth text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
begin
  if v_user is null then
    raise exception 'sem usuário' using errcode = '42501';
  end if;
  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth)
  values (v_user, p_endpoint, p_p256dh, p_auth)
  on conflict (endpoint) do update
    set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth;
end;
$$;

revoke execute on function public.push_subscribe(text, text, text) from public, anon;
grant execute on function public.push_subscribe(text, text, text) to authenticated;

-- Avisos ------------------------------------------------------------------------

create table private.reminders (
  user_id uuid not null references auth.users (id) on delete cascade,
  source_type text not null check (source_type in ('task', 'event')),
  source_id uuid not null,
  fire_at timestamptz not null,
  sent_at timestamptz,
  attempts int not null default 0,
  primary key (source_type, source_id)
);

create index reminders_due on private.reminders (fire_at) where sent_at is null;

create function private.time_zone_of(p_user uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select timezone from public.profiles where id = p_user), 'America/Sao_Paulo');
$$;

/* Prazo sem hora guarda o dia em UTC (como o app lê). */
create function private.task_fire_at(p_task public.tasks)
returns timestamptz
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when p_task.remind_before is null or p_task.due_at is null
      or p_task.deleted_at is not null or p_task.completed_at is not null then null
    when p_task.has_time then p_task.due_at - make_interval(mins => p_task.remind_before)
    else (((p_task.due_at at time zone 'UTC')::date + time '09:00')
          at time zone private.time_zone_of(p_task.user_id)) - make_interval(mins => p_task.remind_before)
  end;
$$;

create function private.event_fire_at(p_event public.events)
returns timestamptz
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when p_event.remind_before is null or p_event.deleted_at is not null then null
    when not p_event.all_day then p_event.starts_at - make_interval(mins => p_event.remind_before)
    else ((p_event.starts_on + time '09:00')
          at time zone private.time_zone_of(p_event.user_id)) - make_interval(mins => p_event.remind_before)
  end;
$$;

-- Hora nova rearma o aviso; hora que já passou nasce como enviada, para não avisar atrasado.
create function private.set_reminder(p_user uuid, p_type text, p_id uuid, p_fire timestamptz)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_fire is null then
    delete from private.reminders where source_type = p_type and source_id = p_id;
    return;
  end if;
  insert into private.reminders as r (user_id, source_type, source_id, fire_at, sent_at)
  values (p_user, p_type, p_id, p_fire,
          case when p_fire < now() - interval '1 minute' then now() end)
  on conflict (source_type, source_id) do update
    set fire_at = excluded.fire_at, sent_at = excluded.sent_at, attempts = 0
    where r.fire_at is distinct from excluded.fire_at;
end;
$$;

create function private.reminder_on_task_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    perform private.set_reminder(old.user_id, 'task', old.id, null);
  else
    perform private.set_reminder(new.user_id, 'task', new.id, private.task_fire_at(new));
  end if;
  return null;
end;
$$;

create function private.reminder_on_event_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    perform private.set_reminder(old.user_id, 'event', old.id, null);
  else
    perform private.set_reminder(new.user_id, 'event', new.id, private.event_fire_at(new));
  end if;
  return null;
end;
$$;

-- "Às 9h" depende do fuso do perfil.
create function private.reminder_on_timezone_change()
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
      where e.user_id = new.id and e.remind_before is not null and e.all_day;
  end if;
  return null;
end;
$$;

create trigger tasks_reminder
  after insert or delete or update of due_at, has_time, remind_before, completed_at, deleted_at
  on public.tasks
  for each row execute function private.reminder_on_task_change();

create trigger events_reminder
  after insert or delete or update of all_day, starts_at, starts_on, remind_before, deleted_at
  on public.events
  for each row execute function private.reminder_on_event_change();

create trigger profiles_reminder
  after update of timezone on public.profiles
  for each row execute function private.reminder_on_timezone_change();

-- Servidor (Edge Function com a chave service_role) --------------------------------

-- Reserva os avisos vencidos: quem reserva manda, então dois envios ao mesmo tempo não
-- repetem. Vencido há mais de 1 hora (servidor parado) não vale mais.
create function public.reminders_claim(p_limit int default 100)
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
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'source_type', c.source_type,
    'source_id', c.source_id,
    'title', coalesce(t.title, e.title),
    'at', case when c.source_type = 'task' then t.due_at else e.starts_at end,
    'day', case when c.source_type = 'task' then (t.due_at at time zone 'UTC')::date else e.starts_on end,
    'timed', case when c.source_type = 'task' then t.has_time else not e.all_day end,
    'time_zone', private.time_zone_of(c.user_id),
    'devices', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', s.id, 'endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth)), '[]'::jsonb)
      from public.push_subscriptions s where s.user_id = c.user_id)
  )), '[]'::jsonb)
  from claimed c
  left join public.tasks t on c.source_type = 'task' and t.id = c.source_id
  left join public.events e on c.source_type = 'event' and e.id = c.source_id;
$$;

-- Nenhum aparelho recebeu por falha passageira: tenta de novo no próximo minuto, até 3 vezes.
create function public.reminders_release(p_type text, p_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update private.reminders set sent_at = null
   where source_type = p_type and source_id = p_id and attempts < 3;
$$;

create function public.push_devices(p_user uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', id, 'endpoint', endpoint, 'p256dh', p256dh, 'auth', auth)), '[]'::jsonb)
  from public.push_subscriptions where user_id = p_user;
$$;

create function public.push_forget(p_ids uuid[])
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.push_subscriptions where id = any (p_ids);
$$;

-- Par de chaves do Web Push (VAPID). A função propõe um par; só o primeiro fica.
create function public.push_server_keys(p_new jsonb default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_keys text;
begin
  select decrypted_secret into v_keys from vault.decrypted_secrets where name = 'push_vapid_keys';
  if v_keys is null and p_new is not null then
    begin
      perform vault.create_secret(p_new::text, 'push_vapid_keys', 'Par de chaves do Web Push');
    exception when unique_violation then
      null; -- Outra chamada criou primeiro: vale a dela.
    end;
    select decrypted_secret into v_keys from vault.decrypted_secrets where name = 'push_vapid_keys';
  end if;
  return v_keys::jsonb;
end;
$$;

revoke execute on function
  public.reminders_claim(int), public.reminders_release(text, uuid), public.push_devices(uuid),
  public.push_forget(uuid[]), public.push_server_keys(jsonb)
  from public, anon, authenticated;
grant execute on function
  public.reminders_claim(int), public.reminders_release(text, uuid), public.push_devices(uuid),
  public.push_forget(uuid[]), public.push_server_keys(jsonb)
  to service_role;

-- A cada minuto -------------------------------------------------------------------

-- O endereço sai do calendar_sync_url, já guardado no Vault: é a função vizinha.
create function private.reminders_tick()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_url text;
  v_secret text;
begin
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

select cron.schedule('reminders-tick', '* * * * *', $$select private.reminders_tick()$$);

revoke execute on all functions in schema private from public, anon, authenticated;
revoke all on private.reminders from public, anon, authenticated;
