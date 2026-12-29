-- Google Agenda · etapa 1: conta Google, vínculos e fila do espelho.
--
-- O app grava tarefas e eventos no banco. Um gatilho decide se cada item deve estar na
-- agenda do Google e marca o vínculo (calendar_links) como pending ou removing; depois
-- chama a função calendar-sync por pg_net. O usuário só lê os vínculos. A conta Google
-- fica no schema private, sem acesso pela API.

create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron with schema pg_catalog;

-- Segredos gerados aqui: ninguém precisa ver nem colar --------------------------

do $$
begin
  if not exists (select 1 from vault.secrets where name = 'calendar_sync_secret') then
    perform vault.create_secret(
      encode(extensions.gen_random_bytes(32), 'hex'),
      'calendar_sync_secret',
      'Cabeçalho x-sync-secret entre o banco e a função calendar-sync'
    );
  end if;
  if not exists (select 1 from vault.secrets where name = 'oauth_state_secret') then
    perform vault.create_secret(
      encode(extensions.gen_random_bytes(32), 'hex'),
      'oauth_state_secret',
      'Assinatura do state do login com o Google'
    );
  end if;
end;
$$;

-- Conta Google ----------------------------------------------------------------

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table private.google_accounts (
  user_id uuid primary key references auth.users (id) on delete cascade,
  google_email text not null,
  refresh_token_secret_id uuid not null,
  scopes text[] not null default '{}',
  status text not null default 'ok' check (status in ('ok', 'revoked')),
  connected_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table private.google_accounts is
  'Uma conta Google por usuário. O token de renovação fica criptografado no Vault.';

-- Vínculos --------------------------------------------------------------------

create table public.calendar_links (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  source_type text not null check (source_type in ('task', 'event')),
  source_id uuid not null,
  google_calendar_id text,
  google_event_id text,
  status text not null default 'pending'
    check (status in ('pending', 'synced', 'removing', 'error', 'gone')),
  error text,
  attempts int not null default 0,
  next_attempt_at timestamptz,
  synced_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, source_type, source_id)
);

comment on table public.calendar_links is
  'Item do app ↔ evento no Google. Só o servidor escreve; o dono lê.';

create index calendar_links_due on public.calendar_links (next_attempt_at)
  where status in ('pending', 'removing');

create trigger calendar_links_timestamps
  before insert or update on public.calendar_links
  for each row execute function public.set_timestamps();

alter table public.calendar_links enable row level security;

create policy "dono lê" on public.calendar_links
  for select to authenticated using (user_id = (select auth.uid()));

revoke all on public.calendar_links from anon, authenticated;
grant select on public.calendar_links to authenticated;

-- Regras do espelho -----------------------------------------------------------

create function private.gcal_connected(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from private.google_accounts where user_id = p_user and status = 'ok'
  );
$$;

create function private.gcal_pref(p_user uuid, p_key text)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select preferences ->> p_key from public.profiles where id = p_user;
$$;

-- Tarefa vai para a agenda: viva, com prazo e horário, e "on" ou a chave ligada.
create function private.gcal_task_wanted(p_task public.tasks)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_task.deleted_at is null
     and p_task.due_at is not null
     and p_task.has_time
     and (
       p_task.calendar = 'on'
       or (p_task.calendar is null
           and coalesce(private.gcal_pref(p_task.user_id, 'gcal_tasks_default')::boolean, false))
     );
$$;

-- Marca o vínculo conforme o item deve ou não estar na agenda. Devolve true se há
-- algo para o servidor fazer. "gone" (apagado no Google) não volta sozinho.
create function private.gcal_enqueue(p_user uuid, p_type text, p_id uuid, p_wanted boolean)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_wanted then
    insert into public.calendar_links (user_id, source_type, source_id, status)
    values (p_user, p_type, p_id, 'pending')
    on conflict (user_id, source_type, source_id) do update
      set status = 'pending', attempts = 0, next_attempt_at = null, error = null
      where public.calendar_links.status <> 'gone';
    return found;
  end if;

  delete from public.calendar_links
   where user_id = p_user and source_type = p_type and source_id = p_id and status = 'gone';
  update public.calendar_links
     set status = 'removing', attempts = 0, next_attempt_at = null, error = null
   where user_id = p_user and source_type = p_type and source_id = p_id;
  return found;
end;
$$;

-- Chama calendar-sync sem esperar a resposta. Sem endereço configurado (ex.: CI), não faz nada.
create function private.gcal_kick(p_body jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_url text;
  v_secret text;
begin
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'calendar_sync_url';
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'calendar_sync_secret';
  if v_url is null or v_secret is null then
    return;
  end if;
  perform net.http_post(
    url := v_url,
    body := p_body,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-sync-secret', v_secret),
    timeout_milliseconds := 5000
  );
end;
$$;

-- Reavalia tudo de ontem em diante (ao conectar ou ao mudar a chave ou a agenda de destino).
create function private.gcal_enqueue_all(p_user uuid)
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
       and (ends_at >= v_since or ends_on >= (v_since at time zone 'UTC')::date)
  loop
    -- Na lixeira: tira do Google o que foi apagado enquanto a conexão estava caída.
    perform private.gcal_enqueue(p_user, 'event', v_event.id, v_event.deleted_at is null);
  end loop;
  perform private.gcal_kick('{"action": "retry"}'::jsonb);
end;
$$;

-- Gatilhos ----------------------------------------------------------------------

create function private.gcal_on_task_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_task public.tasks;
begin
  if tg_op = 'DELETE' then
    v_task := old;
  else
    v_task := new;
  end if;
  if not private.gcal_connected(v_task.user_id) then
    return null;
  end if;
  if private.gcal_enqueue(v_task.user_id, 'task', v_task.id,
       tg_op <> 'DELETE' and private.gcal_task_wanted(v_task)) then
    perform private.gcal_kick(jsonb_build_object(
      'user_id', v_task.user_id, 'source_type', 'task', 'source_id', v_task.id));
  end if;
  return null;
end;
$$;

create function private.gcal_on_event_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event public.events;
begin
  if tg_op = 'DELETE' then
    v_event := old;
  else
    v_event := new;
  end if;
  if not private.gcal_connected(v_event.user_id) then
    return null;
  end if;
  if private.gcal_enqueue(v_event.user_id, 'event', v_event.id,
       tg_op <> 'DELETE' and v_event.deleted_at is null) then
    perform private.gcal_kick(jsonb_build_object(
      'user_id', v_event.user_id, 'source_type', 'event', 'source_id', v_event.id));
  end if;
  return null;
end;
$$;

create function private.gcal_on_preferences_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (old.preferences ->> 'gcal_tasks_default') is distinct from (new.preferences ->> 'gcal_tasks_default')
     or (old.preferences ->> 'gcal_target_calendar_id')
        is distinct from (new.preferences ->> 'gcal_target_calendar_id') then
    perform private.gcal_enqueue_all(new.id);
  end if;
  return null;
end;
$$;

-- Só as colunas que mudam o evento no Google geram envio (posição, notas internas… não).
create trigger tasks_gcal
  after insert or delete
     or update of title, status, completed_at, due_at, has_time, calendar, deleted_at
  on public.tasks
  for each row execute function private.gcal_on_task_change();

create trigger events_gcal
  after insert or delete
     or update of title, all_day, starts_at, ends_at, starts_on, ends_on, location, notes, deleted_at
  on public.events
  for each row execute function private.gcal_on_event_change();

create trigger profiles_gcal
  after update of preferences on public.profiles
  for each row execute function private.gcal_on_preferences_change();

-- Nova tentativa a cada 10 minutos --------------------------------------------

select cron.schedule('gcal-retry', '*/10 * * * *', $$select private.gcal_kick('{"action": "retry"}'::jsonb)$$);

revoke execute on all functions in schema private from public, anon, authenticated;
