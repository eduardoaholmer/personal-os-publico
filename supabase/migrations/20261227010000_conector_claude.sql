-- O conector do Claude: o que ele alcança, decidido aqui no banco.
--
-- Quem entra pelo conector usa a conta da própria pessoa, com um token que traz `client_id`. O token do
-- app não tem esse campo. As políticas "dono …" continuam valendo; estas só apertam, porque são
-- restritivas. Tabela nova precisa entrar numa das três listas: o pgTAP cobra.

do $$
declare
  t text;
  app_only constant text := $q$ (((select auth.jwt()) ->> 'client_id') is null) $q$;
begin
  -- Fora do alcance: finanças, arquivos, aparelhos, vínculo com o Google e o que é só da tela.
  foreach t in array array[
    'finance_accounts', 'finance_bills', 'finance_categories', 'finance_entries',
    'project_files', 'push_subscriptions', 'calendar_links', 'activity', 'widget_layouts', 'saved_views'
  ] loop
    execute format('create policy "conector: não alcança" on public.%I as restrictive for all to authenticated
      using (%s) with check (%s)', t, app_only, app_only);
  end loop;

  -- Só leitura.
  foreach t in array array[
    'profiles', 'workspaces', 'projects', 'milestones', 'project_decisions', 'note_folders', 'entity_links',
    'habits', 'goals', 'workouts', 'workout_sessions', 'study_courses', 'study_sessions',
    'food_dishes', 'food_entries', 'food_items', 'food_meals'
  ] loop
    execute format('create policy "conector: não cria" on public.%I as restrictive for insert to authenticated
      with check (%s)', t, app_only);
    execute format('create policy "conector: não altera" on public.%I as restrictive for update to authenticated
      using (%s)', t, app_only);
    execute format('create policy "conector: não apaga" on public.%I as restrictive for delete to authenticated
      using (%s)', t, app_only);
  end loop;

  -- Lê, cria e altera. Não apaga: nem de vez, nem mandando para a lixeira, nem mexendo no que já está lá.
  foreach t in array array[
    'tasks', 'events', 'notes', 'ideas', 'saved_links', 'habit_logs', 'food_groceries'
  ] loop
    execute format('create policy "conector: não põe na lixeira" on public.%I as restrictive for update
      to authenticated using (%s or deleted_at is null) with check (%s or deleted_at is null)',
      t, app_only, app_only);
    execute format('create policy "conector: não apaga" on public.%I as restrictive for delete to authenticated
      using (%s)', t, app_only);
  end loop;
end;
$$;

create policy "conector: não alcança arquivos" on storage.objects as restrictive for all to authenticated
  using (((select auth.jwt()) ->> 'client_id') is null)
  with check (((select auth.jwt()) ->> 'client_id') is null);

-- As funções que rodam com poder maior não passam pelas políticas: cada uma confere na entrada.

create function private.refuse_connector()
returns void
language plpgsql
stable
set search_path = ''
as $$
begin
  if (auth.jwt() ->> 'client_id') is not null then
    raise exception 'o conector não pode fazer isto' using errcode = '42501';
  end if;
end;
$$;

create or replace function public.google_calendar_status()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select jsonb_build_object('connected', true, 'email', google_email, 'status', status)
       from private.google_accounts where user_id = (select auth.uid()) and ((select auth.jwt()) ->> 'client_id') is null),
    jsonb_build_object('connected', false, 'email', null, 'status', null)
  );
$$;

create or replace function public.push_subscribe(p_endpoint text, p_p256dh text, p_auth text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
begin
  perform private.refuse_connector();
  if v_user is null then
    raise exception 'sem usuário' using errcode = '42501';
  end if;
  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth)
  values (v_user, p_endpoint, p_p256dh, p_auth)
  on conflict (endpoint) do update
    set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth;
end;
$$;

create or replace function public.resolve_calendar_conflict(p_type text, p_id uuid, p_choice text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_link public.calendar_links;
  v_mirror jsonb;
  v_field text;
  v_values jsonb;
  v_kept jsonb := '{}';
  v_discarded jsonb := '{}';
begin
  perform private.refuse_connector();
  if v_user is null then
    raise exception 'sem usuário' using errcode = '42501';
  end if;
  if p_choice not in ('app', 'google') then
    raise exception 'escolha desconhecida: %', p_choice using errcode = '22023';
  end if;
  select * into v_link from public.calendar_links
   where user_id = v_user and source_type = p_type and source_id = p_id for update;
  -- Já resolvido em outro aparelho.
  if not found or v_link.conflict is null then
    return false;
  end if;

  v_mirror := v_link.mirror;
  for v_field, v_values in select * from jsonb_each(v_link.conflict -> 'fields') loop
    if p_choice = 'app' then
      v_mirror := jsonb_set(v_mirror #- array['app', v_field], array['google', v_field],
                            v_values #> '{seen,google}');
      v_kept := v_kept || (v_values -> 'app');
      if jsonb_typeof(v_values -> 'google') = 'object' then
        v_discarded := v_discarded || (v_values -> 'google');
      end if;
    else
      if jsonb_typeof(v_values -> 'google') is distinct from 'object' then
        raise exception 'o app não sabe representar o valor do Google' using errcode = '22023';
      end if;
      v_mirror := jsonb_set(v_mirror #- array['google', v_field], array['app', v_field],
                            v_values #> '{seen,app}');
      v_kept := v_kept || (v_values -> 'google');
      v_discarded := v_discarded || (v_values -> 'app');
    end if;
  end loop;

  update public.calendar_links
     set mirror = v_mirror, conflict = null, status = 'pending',
         attempts = 0, next_attempt_at = null, error = null
   where user_id = v_user and source_type = p_type and source_id = p_id;
  insert into public.activity (user_id, entity_type, entity_id, action, data)
  values (v_user, p_type || 's', p_id, 'sync_conflict', jsonb_build_object(
    'choice', case p_choice when 'app' then 'mine' else 'theirs' end,
    'kept', v_kept, 'discarded', v_discarded, 'source', 'google'));
  perform private.gcal_kick(jsonb_build_object(
    'user_id', v_user, 'source_type', p_type, 'source_id', p_id));
  return true;
end;
$$;

create or replace function public.retry_calendar_link(p_type text, p_id uuid)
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
  perform private.refuse_connector();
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
         google_calendar_id = case when status = 'gone' then null else google_calendar_id end,
         mirror = case when status = 'gone' then null else mirror end,
         detached_days = case when status = 'gone' then '{}' else detached_days end
   where user_id = v_user and source_type = p_type and source_id = p_id;
  if found then
    perform private.gcal_kick(jsonb_build_object(
      'user_id', v_user, 'source_type', p_type, 'source_id', p_id));
  end if;
end;
$$;
