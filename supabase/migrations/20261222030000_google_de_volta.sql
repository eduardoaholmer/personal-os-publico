-- Google de volta para o app: o que muda no Google num item criado aqui vem para o app, com
-- mesclagem por campo. O vínculo guarda como cada lado estava quando os dois combinaram
-- (mirror); quem compara é a função calendar-sync (_shared/reconcile.ts).

alter table public.calendar_links
  add column mirror jsonb check (jsonb_typeof(mirror) = 'object'),
  add column conflict jsonb check (jsonb_typeof(conflict) = 'object'),
  add column detached_days date[] not null default '{}';

comment on column public.calendar_links.mirror is
  'Retrato dos dois lados na última sincronização: {app, google, updated}.';
comment on column public.calendar_links.conflict is
  'O mesmo campo mudou nos dois lados: {at, fields: {campo: {app, google, seen}}}. Nulo = nada a escolher.';
comment on column public.calendar_links.detached_days is
  'Dias da série mudados sozinhos no Google: no app, quem aparece nesse dia é o evento do Google.';

create index calendar_links_conflict on public.calendar_links (user_id) where conflict is not null;

alter table private.google_accounts add column pulled_at timestamptz not null default now();

-- Servidor ----------------------------------------------------------------------

create or replace function public.gcal_finish_link(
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
           mirror = nullif(p_result -> 'mirror', 'null'::jsonb),
           conflict = nullif(p_result -> 'conflict', 'null'::jsonb),
           detached_days = array(
             select jsonb_array_elements_text(coalesce(p_result -> 'detached_days', '[]'::jsonb))::date),
           error = null, attempts = 0, next_attempt_at = null, synced_at = now()
     where user_id = p_user and source_type = p_type and source_id = p_id and updated_at = p_expected;
  elsif v_outcome = 'gone' then
    update public.calendar_links
       set status = 'gone', conflict = null, error = null, attempts = 0, next_attempt_at = null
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

-- Grava no app o que veio do Google e o resultado, juntos. Devolve false, sem gravar nada, se o
-- item ou o vínculo mudou desde a leitura: a mudança já pôs o item na fila de novo.
create function public.gcal_apply_remote(
  p_user uuid, p_type text, p_id uuid,
  p_link_expected timestamptz, p_source_expected timestamptz, p_patch jsonb, p_result jsonb
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_updated timestamptz;
begin
  -- O item antes do vínculo, na mesma ordem dos gatilhos.
  if p_type = 'task' then
    perform 1 from public.tasks
      where id = p_id and user_id = p_user and updated_at = p_source_expected for update;
  else
    perform 1 from public.events
      where id = p_id and user_id = p_user and updated_at = p_source_expected for update;
  end if;
  if not found then
    return false;
  end if;
  perform 1 from public.calendar_links
    where user_id = p_user and source_type = p_type and source_id = p_id and updated_at = p_link_expected
    for update;
  if not found then
    return false;
  end if;

  if p_type = 'task' then
    update public.tasks set
      title = case when p_patch ? 'title' then p_patch ->> 'title' else title end,
      due_at = case when p_patch ? 'due_at' then (p_patch ->> 'due_at')::timestamptz else due_at end,
      has_time = case when p_patch ? 'has_time' then (p_patch ->> 'has_time')::boolean else has_time end
    where id = p_id and user_id = p_user;
  else
    update public.events set
      title = case when p_patch ? 'title' then p_patch ->> 'title' else title end,
      location = case when p_patch ? 'location' then p_patch ->> 'location' else location end,
      notes = case when p_patch ? 'notes' then p_patch ->> 'notes' else notes end,
      all_day = case when p_patch ? 'all_day' then (p_patch ->> 'all_day')::boolean else all_day end,
      starts_at = case when p_patch ? 'starts_at' then (p_patch ->> 'starts_at')::timestamptz else starts_at end,
      ends_at = case when p_patch ? 'ends_at' then (p_patch ->> 'ends_at')::timestamptz else ends_at end,
      starts_on = case when p_patch ? 'starts_on' then (p_patch ->> 'starts_on')::date else starts_on end,
      ends_on = case when p_patch ? 'ends_on' then (p_patch ->> 'ends_on')::date else ends_on end,
      recurrence = case when p_patch ? 'recurrence' then p_patch ->> 'recurrence' else recurrence end,
      recurrence_until = case when p_patch ? 'recurrence_until'
        then (p_patch ->> 'recurrence_until')::date else recurrence_until end,
      recurrence_skip = case when p_patch ? 'recurrence_skip'
        then array(select jsonb_array_elements_text(p_patch -> 'recurrence_skip')::date)
        else recurrence_skip end
    where id = p_id and user_id = p_user;
  end if;

  -- O gatilho acabou de pôr o item na fila; os dois lados já combinam, então sai dela.
  select updated_at into v_updated from public.calendar_links
   where user_id = p_user and source_type = p_type and source_id = p_id;
  return public.gcal_finish_link(p_user, p_type, p_id, v_updated, p_result);
end;
$$;

-- Contas para buscar mudanças: de quem abriu o app agora (p_user) ou de todas, na rodada do cron.
create function public.gcal_pull_targets(p_user uuid default null, p_min_age int default 60, p_limit int default 50)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(t), '[]'::jsonb) from (
    select a.user_id, a.pulled_at,
           array_agg(distinct l.google_calendar_id) as calendars
      from private.google_accounts a
      join public.calendar_links l on l.user_id = a.user_id and l.google_calendar_id is not null
     where a.status = 'ok'
       and (p_user is null or a.user_id = p_user)
       and a.pulled_at <= now() - make_interval(secs => p_min_age)
     group by a.user_id, a.pulled_at
     order by a.pulled_at
     limit p_limit
  ) t;
$$;

create function public.gcal_mark_pulled(p_user uuid, p_at timestamptz)
returns void
language sql
security definer
set search_path = ''
as $$
  update private.google_accounts set pulled_at = greatest(pulled_at, p_at) where user_id = p_user;
$$;

create function public.gcal_links_by_event(p_user uuid, p_ids text[])
returns setof public.calendar_links
language sql
stable
security definer
set search_path = ''
as $$
  select * from public.calendar_links where user_id = p_user and google_event_id = any (p_ids);
$$;

-- {id do evento no Google: [dias]} das séries com dias mudados sozinhos no Google.
create function public.gcal_detached_days(p_user uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_object_agg(google_event_id, to_jsonb(detached_days)), '{}'::jsonb)
    from public.calendar_links
   where user_id = p_user and google_event_id is not null and detached_days <> '{}';
$$;

revoke execute on function
  public.gcal_apply_remote(uuid, text, uuid, timestamptz, timestamptz, jsonb, jsonb),
  public.gcal_pull_targets(uuid, int, int),
  public.gcal_mark_pulled(uuid, timestamptz),
  public.gcal_links_by_event(uuid, text[]),
  public.gcal_detached_days(uuid)
from public, anon, authenticated;
grant execute on function
  public.gcal_apply_remote(uuid, text, uuid, timestamptz, timestamptz, jsonb, jsonb),
  public.gcal_pull_targets(uuid, int, int),
  public.gcal_mark_pulled(uuid, timestamptz),
  public.gcal_links_by_event(uuid, text[]),
  public.gcal_detached_days(uuid)
to service_role;

-- App ---------------------------------------------------------------------------

-- A escolha da pessoa: vale o app ('app') ou o Google ('google') em todos os campos em disputa.
-- Acerta o retrato para o lado escolhido parecer o único que mudou; quem grava é a calendar-sync.
create function public.resolve_calendar_conflict(p_type text, p_id uuid, p_choice text)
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

revoke execute on function public.resolve_calendar_conflict(text, uuid, text) from public, anon;
grant execute on function public.resolve_calendar_conflict(text, uuid, text) to authenticated;

-- "Pôr na agenda de novo" começa do zero: o retrato do evento apagado não vale mais.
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
