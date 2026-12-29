-- Treinos: fichas e treinos feitos.
--
-- Os exercícios da ficha e as séries do treino ficam em jsonb, dentro do próprio registro:
-- na academia, sem internet, um treino inteiro é uma alteração só na fila do aparelho.
-- O app junta as listas item a item quando dois aparelhos mexem no mesmo registro.
--
-- exercises / plan: [{ id, name, muscle, sets, reps, kg, rest }]  (rest em segundos)
-- entries:          [{ exercise, name, n, reps, kg, at }]         (uma por série feita)

-- Fichas ----------------------------------------------------------------------

create table public.workouts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  workspace_id uuid not null,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  focus text not null default '' check (char_length(focus) <= 80),
  exercises jsonb not null default '[]' check (
    case when jsonb_typeof(exercises) = 'array' then
      jsonb_array_length(exercises) <= 40
      and not jsonb_path_exists(exercises, '$[*] ? (!(
        @.id.type() == "string" && @.id != ""
        && @.name.type() == "string" && @.name like_regex "[^[:space:]]" && !(@.name like_regex "^.{121}")
        && @.muscle.type() == "string" && !(@.muscle like_regex "^.{81}")
        && @.sets.type() == "number" && @.sets >= 1 && @.sets <= 20
        && @.reps.type() == "number" && @.reps >= 1 && @.reps <= 200
        && @.kg.type() == "number" && @.kg >= 0 && @.kg <= 1000
        && @.rest.type() == "number" && @.rest >= 0 && @.rest <= 900
      ))')
    else false end
  ),
  position double precision not null default 0,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint workouts_owner unique (id, user_id),
  constraint workouts_workspace_fk foreign key (workspace_id, user_id)
    references public.workspaces (id, user_id)
);

comment on table public.workouts is
  'Fichas de treino. A carga de cada exercício acompanha a do último treino encerrado.';

create index workouts_active on public.workouts (user_id, position) where deleted_at is null;

-- Treinos feitos ----------------------------------------------------------------

create table public.workout_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  workspace_id uuid not null,
  workout_id uuid not null,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  plan jsonb not null default '[]' check (
    case when jsonb_typeof(plan) = 'array' then
      jsonb_array_length(plan) <= 40
      and not jsonb_path_exists(plan, '$[*] ? (!(
        @.id.type() == "string" && @.id != ""
        && @.name.type() == "string" && @.name like_regex "[^[:space:]]" && !(@.name like_regex "^.{121}")
        && @.muscle.type() == "string" && !(@.muscle like_regex "^.{81}")
        && @.sets.type() == "number" && @.sets >= 1 && @.sets <= 20
        && @.reps.type() == "number" && @.reps >= 1 && @.reps <= 200
        && @.kg.type() == "number" && @.kg >= 0 && @.kg <= 1000
        && @.rest.type() == "number" && @.rest >= 0 && @.rest <= 900
      ))')
    else false end
  ),
  entries jsonb not null default '[]' check (
    case when jsonb_typeof(entries) = 'array' then
      jsonb_array_length(entries) <= 800
      and not jsonb_path_exists(entries, '$[*] ? (!(
        @.exercise.type() == "string" && @.exercise != ""
        && @.name.type() == "string" && !(@.name like_regex "^.{121}")
        && @.n.type() == "number" && @.n >= 1 && @.n <= 20
        && @.reps.type() == "number" && @.reps >= 0 && @.reps <= 200
        && @.kg.type() == "number" && @.kg >= 0 && @.kg <= 1000
        && @.at.type() == "string"
      ))')
    else false end
  ),
  notes text not null default '' check (char_length(notes) <= 5000),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint workout_sessions_workspace_fk foreign key (workspace_id, user_id)
    references public.workspaces (id, user_id),
  constraint workout_sessions_workout_fk foreign key (workout_id, user_id)
    references public.workouts (id, user_id),
  constraint workout_sessions_when check (finished_at is null or finished_at >= started_at)
);

comment on table public.workout_sessions is
  'Um treino feito (ou em andamento, sem finished_at). plan é a cópia da ficha no início.';

create index workout_sessions_recent on public.workout_sessions (user_id, started_at desc)
  where deleted_at is null;

create trigger workouts_timestamps
  before insert or update on public.workouts
  for each row execute function public.set_timestamps();
create trigger workout_sessions_timestamps
  before insert or update on public.workout_sessions
  for each row execute function public.set_timestamps();

-- RLS --------------------------------------------------------------------------

alter table public.workouts enable row level security;
alter table public.workout_sessions enable row level security;

create policy "dono lê" on public.workouts
  for select to authenticated using (user_id = (select auth.uid()));
create policy "dono cria" on public.workouts
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "dono altera" on public.workouts
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "dono apaga" on public.workouts
  for delete to authenticated using (user_id = (select auth.uid()));

create policy "dono lê" on public.workout_sessions
  for select to authenticated using (user_id = (select auth.uid()));
create policy "dono cria" on public.workout_sessions
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "dono altera" on public.workout_sessions
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "dono apaga" on public.workout_sessions
  for delete to authenticated using (user_id = (select auth.uid()));

revoke all on public.workouts, public.workout_sessions from anon, authenticated;
grant select, insert, update, delete on public.workouts, public.workout_sessions to authenticated;

-- Espaço com ficha de treino também não vai para a lixeira ------------------------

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
    )
  ) then
    raise exception 'espaço com itens ativos'
      using errcode = 'P0001', hint = 'workspace_has_items';
  end if;
  return new;
end;
$$;
