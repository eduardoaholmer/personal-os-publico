-- Hábitos e metas.
--
-- habits:     o hábito e a sua frequência, num campo só para dois aparelhos nunca se juntarem
--             pela metade: 'daily', 'days:135' (0 = domingo) ou 'week:3' (vezes por semana).
-- habit_logs: um registro por dia feito. Desmarcar é exclusão lógica. Dois aparelhos sem
--             internet podem marcar o mesmo dia: quem conta olha os dias, não as linhas.
-- goals:      uma meta conta algo que já existe (hábito, treinos ou tarefas de um projeto);
--             o andamento é calculado e nunca é digitado.
--
-- Sequência, semana e andamento são calculados no app a partir dos registros.

-- Hábitos ---------------------------------------------------------------------

create table public.habits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  workspace_id uuid not null,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  frequency text not null default 'daily' check (frequency ~ '^(daily|days:[0-6]{1,7}|week:[1-7])$'),
  source text not null default 'manual' check (source in ('manual', 'workouts')),
  remind_at text check (remind_at ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  pauses jsonb not null default '[]' check (
    case when jsonb_typeof(pauses) = 'array' then
      jsonb_array_length(pauses) <= 200
      and not jsonb_path_exists(pauses, '$[*] ? (!(
        @.from.type() == "string" && @.from like_regex "^[0-9]{4}-[0-9]{2}-[0-9]{2}$"
        && (@.to.type() == "null"
            || (@.to.type() == "string" && @.to like_regex "^[0-9]{4}-[0-9]{2}-[0-9]{2}$"))
      ))')
    else false end
  ),
  starts_on date not null default current_date,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint habits_id_user_key unique (id, user_id),
  constraint habits_workspace_fk foreign key (workspace_id, user_id)
    references public.workspaces (id, user_id)
);

comment on column public.habits.source is
  'manual: a pessoa marca. workouts: o dia conta sozinho quando um treino termina.';
comment on column public.habits.remind_at is
  'Hora do aviso (HH:MM, fuso do perfil) nos dias em que o hábito ainda falta. Nulo = sem lembrete.';
comment on column public.habits.pauses is
  'Pausas [{ from, to }], dias inclusivos; to nulo = pausado agora. Dia pausado não quebra a sequência.';

create index habits_active on public.habits (user_id, created_at) where deleted_at is null;

create table public.habit_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  habit_id uuid not null,
  day date not null,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint habit_logs_habit_fk foreign key (habit_id, user_id) references public.habits (id, user_id)
);

create index habit_logs_days on public.habit_logs (user_id, day desc, id) where deleted_at is null;
create index habit_logs_habit on public.habit_logs (habit_id, day) where deleted_at is null;

-- Metas -------------------------------------------------------------------------

create table public.goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  workspace_id uuid not null,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  target int not null check (target between 1 and 100000),
  source text not null check (source in ('habit', 'workouts', 'project')),
  habit_id uuid,
  project_id uuid,
  starts_on date not null,
  ends_on date,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint goals_workspace_fk foreign key (workspace_id, user_id)
    references public.workspaces (id, user_id),
  constraint goals_habit_fk foreign key (habit_id, user_id) references public.habits (id, user_id),
  constraint goals_project_fk foreign key (project_id, user_id) references public.projects (id, user_id),
  constraint goals_source check (
    (source = 'habit') = (habit_id is not null) and (source = 'project') = (project_id is not null)
  ),
  constraint goals_period check (ends_on is null or ends_on >= starts_on)
);

create index goals_active on public.goals (user_id, created_at) where deleted_at is null;

create trigger habits_timestamps
  before insert or update on public.habits
  for each row execute function public.set_timestamps();
create trigger habit_logs_timestamps
  before insert or update on public.habit_logs
  for each row execute function public.set_timestamps();
create trigger goals_timestamps
  before insert or update on public.goals
  for each row execute function public.set_timestamps();

-- RLS --------------------------------------------------------------------------

alter table public.habits enable row level security;
alter table public.habit_logs enable row level security;
alter table public.goals enable row level security;

create policy "dono lê" on public.habits
  for select to authenticated using (user_id = (select auth.uid()));
create policy "dono cria" on public.habits
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "dono altera" on public.habits
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "dono apaga" on public.habits
  for delete to authenticated using (user_id = (select auth.uid()));

create policy "dono lê" on public.habit_logs
  for select to authenticated using (user_id = (select auth.uid()));
create policy "dono cria" on public.habit_logs
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "dono altera" on public.habit_logs
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "dono apaga" on public.habit_logs
  for delete to authenticated using (user_id = (select auth.uid()));

create policy "dono lê" on public.goals
  for select to authenticated using (user_id = (select auth.uid()));
create policy "dono cria" on public.goals
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "dono altera" on public.goals
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "dono apaga" on public.goals
  for delete to authenticated using (user_id = (select auth.uid()));

revoke all on public.habits, public.habit_logs, public.goals from anon, authenticated;
grant select, insert, update, delete on public.habits, public.habit_logs, public.goals to authenticated;

-- Espaço com hábito ou meta também não vai para a lixeira --------------------------

create or replace function public.guard_workspace_delete()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if new.deleted_at is not null and old.deleted_at is null and (
    exists (
      select 1 from public.tasks
       where workspace_id = new.id and deleted_at is null and completed_at is null
    ) or exists (
      select 1 from public.projects
       where workspace_id = new.id and deleted_at is null and archived_at is null
    ) or exists (
      select 1 from public.notes
       where workspace_id = new.id and deleted_at is null
    ) or exists (
      select 1 from public.workouts
       where workspace_id = new.id and deleted_at is null
    ) or exists (
      select 1 from public.habits
       where workspace_id = new.id and deleted_at is null
    ) or exists (
      select 1 from public.goals
       where workspace_id = new.id and deleted_at is null
    )
  ) then
    raise exception 'espaço com itens ativos'
      using errcode = 'P0001', hint = 'workspace_has_items';
  end if;
  return new;
end;
$$;

-- Lembrete do hábito ----------------------------------------------------------------
-- Usa a mesma fila dos lembretes de tarefa e evento (private.reminders, slot 1). Só avisa
-- no dia em que o hábito ainda falta: marcar o dia passa o aviso para o próximo.

alter table private.reminders drop constraint reminders_source_type_check;
alter table private.reminders add constraint reminders_source_type_check
  check (source_type in ('task', 'event', 'habit'));

/* O hábito ainda pede alguma coisa neste dia? Pausado, feito ou com a semana cumprida, não. */
create function private.habit_pending(p_habit public.habits, p_day date, p_zone text, p_week_start int)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  with done as (
    select l.day from public.habit_logs l
     where p_habit.source = 'manual' and l.habit_id = p_habit.id and l.deleted_at is null
       and l.day between p_day - 6 and p_day + 6
    union
    select (s.started_at at time zone p_zone)::date from public.workout_sessions s
     where p_habit.source = 'workouts' and s.user_id = p_habit.user_id
       and s.deleted_at is null and s.finished_at is not null
       and s.started_at between p_day - interval '8 days' and p_day + interval '8 days'
  ), week as (
    select p_day - ((extract(dow from p_day)::int - p_week_start + 7) % 7) as first
  )
  select p_day >= p_habit.starts_on
    and not exists (
      select 1 from jsonb_array_elements(p_habit.pauses) p
       where p_day >= (p ->> 'from')::date and (p ->> 'to' is null or p_day <= (p ->> 'to')::date)
    )
    and not exists (select 1 from done where day = p_day)
    and case split_part(p_habit.frequency, ':', 1)
      when 'daily' then true
      when 'days' then strpos(split_part(p_habit.frequency, ':', 2), extract(dow from p_day)::int::text) > 0
      else (select count(*) from done, week where day between first and first + 6)
           < split_part(p_habit.frequency, ':', 2)::int
    end;
$$;

/* O próximo aviso. Duas semanas bastam: toda semana tem ao menos um dia que pede o hábito. */
create function private.habit_fire_at(p_habit public.habits)
returns timestamptz
language sql
stable
security definer
set search_path = ''
as $$
  select f.fire_at
    from (select private.time_zone_of(p_habit.user_id) as zone,
                 coalesce((select week_start from public.profiles where id = p_habit.user_id), 1) as week_start
         ) as profile
   cross join lateral generate_series(0, 13) as n
   cross join lateral (select (now() at time zone profile.zone)::date + n as day) as d
   cross join lateral (select (d.day + p_habit.remind_at::time) at time zone profile.zone as fire_at) as f
   where p_habit.remind_at is not null and p_habit.deleted_at is null
     and f.fire_at > now() - interval '1 minute'
     and private.habit_pending(p_habit, d.day, profile.zone, profile.week_start)
   order by d.day
   limit 1;
$$;

create function private.set_habit_reminder(p_habit public.habits)
returns void
language sql
security definer
set search_path = ''
as $$
  select private.set_reminder(p_habit.user_id, 'habit', p_habit.id, 1, private.habit_fire_at(p_habit));
$$;

create function private.reminder_on_habit_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    delete from private.reminders where source_type = 'habit' and source_id = old.id;
  else
    perform private.set_habit_reminder(new);
  end if;
  return null;
end;
$$;

create trigger habits_reminder
  after insert or delete
     or update of frequency, source, remind_at, pauses, starts_on, deleted_at
  on public.habits
  for each row execute function private.reminder_on_habit_change();

create function private.reminder_on_habit_log()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.set_habit_reminder(h) from public.habits h
    where h.id = coalesce(new.habit_id, old.habit_id) and h.remind_at is not null;
  return null;
end;
$$;

create trigger habit_logs_reminder
  after insert or delete or update of day, deleted_at
  on public.habit_logs
  for each row execute function private.reminder_on_habit_log();

-- Terminar, reabrir ou apagar um treino muda os hábitos que se marcam por treino.
create function private.reminder_on_workout()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.set_habit_reminder(h) from public.habits h
    where h.user_id = coalesce(new.user_id, old.user_id)
      and h.source = 'workouts' and h.remind_at is not null;
  return null;
end;
$$;

create trigger workout_sessions_habit_reminder
  after insert or delete or update of started_at, finished_at, deleted_at
  on public.workout_sessions
  for each row execute function private.reminder_on_workout();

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
  if new.timezone is distinct from old.timezone or new.week_start is distinct from old.week_start then
    perform private.set_habit_reminder(h)
       from public.habits h
      where h.user_id = new.id and h.remind_at is not null;
  end if;
  return null;
end;
$$;

drop trigger profiles_reminder on public.profiles;
create trigger profiles_reminder
  after update of timezone, week_start on public.profiles
  for each row execute function private.reminder_on_timezone_change();

-- Depois de avisar (ou de perder a hora), arma a próxima ocorrência da série e do hábito.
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
  select private.set_habit_reminder(h)
    from private.reminders r
    join public.habits h on h.id = r.source_id
   where r.source_type = 'habit'
     and (r.sent_at < now() - interval '5 minutes' or r.fire_at < now() - interval '1 hour');
$$;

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
    select c.*, coalesce(t.title, e.title, h.name) as title, t.due_at, t.has_time, e.all_day,
           c.fire_at + make_interval(
             mins => case c.slot when 1 then e.remind_before else e.remind_before_2 end) as event_start,
           private.time_zone_of(c.user_id) as zone
      from claimed c
      left join public.tasks t on c.source_type = 'task' and t.id = c.source_id
      left join public.events e on c.source_type = 'event' and e.id = c.source_id
      left join public.habits h on c.source_type = 'habit' and h.id = c.source_id
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'source_type', i.source_type,
    'source_id', i.source_id,
    'slot', i.slot,
    'title', i.title,
    'at', case i.source_type when 'task' then i.due_at when 'event' then i.event_start else i.fire_at end,
    'day', case i.source_type
             when 'task' then (i.due_at at time zone 'UTC')::date
             when 'event' then (i.event_start at time zone i.zone)::date
             else (i.fire_at at time zone i.zone)::date end,
    'timed', case i.source_type when 'task' then i.has_time when 'event' then not i.all_day else true end,
    'time_zone', i.zone,
    'devices', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', s.id, 'endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth)), '[]'::jsonb)
      from public.push_subscriptions s where s.user_id = i.user_id)
  ) order by i.fire_at), '[]'::jsonb)
  from items i;
$$;

revoke execute on all functions in schema private from public, anon, authenticated;
