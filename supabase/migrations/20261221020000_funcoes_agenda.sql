-- Google Agenda · etapa 1: funções chamadas pelo servidor (Edge Functions com a chave
-- service_role) e pelo app.
--
-- As do servidor ficam em public porque a API REST só expõe public; o execute é só do
-- service_role. Nenhuma devolve o token para o app.

-- Servidor ----------------------------------------------------------------------

create function public.gcal_server_secrets()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'state_secret', (select decrypted_secret from vault.decrypted_secrets where name = 'oauth_state_secret'),
    'sync_secret', (select decrypted_secret from vault.decrypted_secrets where name = 'calendar_sync_secret')
  );
$$;

create function public.gcal_save_account(
  p_user uuid, p_email text, p_refresh_token text, p_scopes text[], p_target text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_secret uuid;
begin
  select refresh_token_secret_id into v_secret from private.google_accounts where user_id = p_user;
  if v_secret is null then
    v_secret := vault.create_secret(p_refresh_token, 'gcal_refresh_' || p_user::text,
      'Token de renovação do Google Agenda');
  else
    perform vault.update_secret(v_secret, p_refresh_token);
  end if;

  insert into private.google_accounts (user_id, google_email, refresh_token_secret_id, scopes, status)
  values (p_user, p_email, v_secret, p_scopes, 'ok')
  on conflict (user_id) do update
    set google_email = excluded.google_email,
        refresh_token_secret_id = excluded.refresh_token_secret_id,
        scopes = excluded.scopes,
        status = 'ok',
        updated_at = now();

  -- A agenda escolhida antes (por este ou outro aparelho) continua valendo.
  update public.profiles
     set preferences = preferences || jsonb_build_object('gcal_target_calendar_id', p_target)
   where id = p_user and not (preferences ? 'gcal_target_calendar_id');

  perform private.gcal_enqueue_all(p_user);
end;
$$;

create function public.gcal_account(p_user uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'email', a.google_email,
    'status', a.status,
    'refresh_token', s.decrypted_secret,
    'time_zone', coalesce(p.timezone, 'America/Sao_Paulo'),
    'preferences', coalesce(p.preferences, '{}'::jsonb)
  )
    from private.google_accounts a
    join vault.decrypted_secrets s on s.id = a.refresh_token_secret_id
    left join public.profiles p on p.id = a.user_id
   where a.user_id = p_user;
$$;

create function public.gcal_mark_revoked(p_user uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update private.google_accounts set status = 'revoked', updated_at = now() where user_id = p_user;
  update public.calendar_links
     set status = 'error', error = 'Reconecte o Google Agenda', next_attempt_at = null
   where user_id = p_user and status in ('pending', 'removing');
$$;

create function public.gcal_delete_account(p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_secret uuid;
begin
  delete from private.google_accounts where user_id = p_user
  returning refresh_token_secret_id into v_secret;
  if v_secret is not null then
    delete from vault.secrets where id = v_secret;
  end if;
  delete from public.calendar_links where user_id = p_user;
end;
$$;

create function public.gcal_due_links(p_limit int default 100)
returns setof public.calendar_links
language sql
stable
security definer
set search_path = ''
as $$
  select * from public.calendar_links
   where status in ('pending', 'removing')
     and (next_attempt_at is null or next_attempt_at <= now())
     and private.gcal_connected(user_id)
   order by next_attempt_at nulls first, updated_at
   limit p_limit;
$$;

create function public.gcal_sync_context(p_user uuid, p_type text, p_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_link public.calendar_links;
  v_task public.tasks;
  v_event public.events;
  v_source jsonb;
  v_wanted boolean := false;
begin
  select * into v_link from public.calendar_links
   where user_id = p_user and source_type = p_type and source_id = p_id;
  if not found then
    return null;
  end if;
  if p_type = 'task' then
    select * into v_task from public.tasks where id = p_id and user_id = p_user;
    if found then
      v_source := to_jsonb(v_task);
      v_wanted := private.gcal_task_wanted(v_task);
    end if;
  else
    select * into v_event from public.events where id = p_id and user_id = p_user;
    if found then
      v_source := to_jsonb(v_event);
      v_wanted := v_event.deleted_at is null;
    end if;
  end if;
  return jsonb_build_object(
    'link', to_jsonb(v_link),
    'source', v_source,
    'wanted', v_wanted,
    'time_zone', coalesce((select timezone from public.profiles where id = p_user), 'America/Sao_Paulo'),
    'target_calendar_id', coalesce(private.gcal_pref(p_user, 'gcal_target_calendar_id'), 'primary')
  );
end;
$$;

-- Grava o resultado só se o vínculo não mudou desde a leitura (p_expected = updated_at lido).
create function public.gcal_finish_link(
  p_user uuid, p_type text, p_id uuid, p_expected timestamptz, p_result jsonb
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_outcome text := p_result ->> 'outcome';
begin
  if v_outcome = 'removed' then
    delete from public.calendar_links
     where user_id = p_user and source_type = p_type and source_id = p_id and updated_at = p_expected;
  elsif v_outcome = 'synced' then
    update public.calendar_links
       set status = 'synced',
           google_calendar_id = p_result ->> 'google_calendar_id',
           google_event_id = p_result ->> 'google_event_id',
           error = null, attempts = 0, next_attempt_at = null, synced_at = now()
     where user_id = p_user and source_type = p_type and source_id = p_id and updated_at = p_expected;
  elsif v_outcome = 'gone' then
    update public.calendar_links
       set status = 'gone', error = null, attempts = 0, next_attempt_at = null
     where user_id = p_user and source_type = p_type and source_id = p_id and updated_at = p_expected;
  elsif v_outcome = 'failed' then
    update public.calendar_links
       set status = p_result ->> 'status',
           error = p_result ->> 'error',
           attempts = (p_result ->> 'attempts')::int,
           next_attempt_at = (p_result ->> 'next_attempt_at')::timestamptz
     where user_id = p_user and source_type = p_type and source_id = p_id and updated_at = p_expected;
  else
    raise exception 'resultado desconhecido: %', v_outcome;
  end if;
  return found;
end;
$$;

revoke execute on function
  public.gcal_server_secrets(),
  public.gcal_save_account(uuid, text, text, text[], text),
  public.gcal_account(uuid),
  public.gcal_mark_revoked(uuid),
  public.gcal_delete_account(uuid),
  public.gcal_due_links(int),
  public.gcal_sync_context(uuid, text, uuid),
  public.gcal_finish_link(uuid, text, uuid, timestamptz, jsonb)
from public, anon, authenticated;

grant execute on function
  public.gcal_server_secrets(),
  public.gcal_save_account(uuid, text, text, text[], text),
  public.gcal_account(uuid),
  public.gcal_mark_revoked(uuid),
  public.gcal_delete_account(uuid),
  public.gcal_due_links(int),
  public.gcal_sync_context(uuid, text, uuid),
  public.gcal_finish_link(uuid, text, uuid, timestamptz, jsonb)
to service_role;

-- App -------------------------------------------------------------------------

create function public.google_calendar_status()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select jsonb_build_object('connected', true, 'email', google_email, 'status', status)
       from private.google_accounts where user_id = (select auth.uid())),
    jsonb_build_object('connected', false, 'email', null, 'status', null)
  );
$$;

comment on function public.google_calendar_status() is
  'Se a conta Google está conectada, com qual e-mail e se o token ainda vale. Nunca o token.';

-- "Tentar de novo" e "Pôr na agenda de novo": zera as tentativas e chama o servidor.
create function public.retry_calendar_link(p_type text, p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_task public.tasks;
  v_event public.events;
  v_wanted boolean := false;
begin
  if v_user is null then
    raise exception 'sem usuário' using errcode = '42501';
  end if;
  if p_type = 'task' then
    select * into v_task from public.tasks where id = p_id and user_id = v_user;
    v_wanted := found and private.gcal_task_wanted(v_task);
  else
    select * into v_event from public.events where id = p_id and user_id = v_user;
    v_wanted := found and v_event.deleted_at is null;
  end if;
  update public.calendar_links
     set status = case when v_wanted then 'pending' else 'removing' end,
         attempts = 0, next_attempt_at = null, error = null,
         google_event_id = case when status = 'gone' then null else google_event_id end,
         google_calendar_id = case when status = 'gone' then null else google_calendar_id end
   where user_id = v_user and source_type = p_type and source_id = p_id;
  if found then
    perform private.gcal_kick(jsonb_build_object(
      'user_id', v_user, 'source_type', p_type, 'source_id', p_id));
  end if;
end;
$$;

revoke execute on function public.google_calendar_status(), public.retry_calendar_link(text, uuid)
  from public, anon;
grant execute on function public.google_calendar_status(), public.retry_calendar_link(text, uuid)
  to authenticated;
