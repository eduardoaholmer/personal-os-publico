-- Etapa 4 · tarefas e visualizações salvas.
--
-- Prazo: due_at + has_time.
--   has_time = true  → due_at é o instante exato (exibido no fuso do perfil).
--   has_time = false → só a data importa; due_at guarda essa data às 00:00 UTC e a tela
--                      lê a parte de data em UTC. Assim, trocar o fuso do perfil não muda
--                      o dia de uma tarefa sem hora.
-- Recorrência: RRULE em texto (subconjunto: DAILY, WEEKLY com BYDAY, MONTHLY, YEARLY,
-- INTERVAL). Concluir uma recorrente cria a próxima ocorrência no aparelho.

-- Chaves compostas (id, user_id) para que uma linha só aponte para linhas do mesmo dono.
alter table public.workspaces add constraint workspaces_id_user_key unique (id, user_id);

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  workspace_id uuid not null,
  project_id uuid,
  milestone_id uuid,
  parent_id uuid,
  title text not null check (char_length(btrim(title)) between 1 and 500),
  notes text not null default '' check (char_length(notes) <= 20000),
  status text not null default 'todo' check (status in ('todo', 'doing', 'review', 'done')),
  priority text not null default 'medium' check (priority in ('low', 'medium', 'high')),
  due_at timestamptz,
  has_time boolean not null default false,
  remind_at timestamptz,
  recurrence text check (recurrence is null or recurrence ~ '^FREQ=(DAILY|WEEKLY|MONTHLY|YEARLY)(;[A-Z]+=[A-Z0-9,+-]+)*$'),
  position double precision not null default 0,
  completed_at timestamptz,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint tasks_id_user_key unique (id, user_id),
  constraint tasks_workspace_fk foreign key (workspace_id, user_id)
    references public.workspaces (id, user_id),
  constraint tasks_parent_fk foreign key (parent_id, user_id)
    references public.tasks (id, user_id) on delete cascade,
  constraint tasks_not_own_parent check (parent_id is null or parent_id <> id),
  constraint tasks_done_has_date check ((status = 'done') = (completed_at is not null)),
  constraint tasks_time_needs_due check (not has_time or due_at is not null),
  constraint tasks_recurrence_needs_due check (recurrence is null or due_at is not null)
);

comment on column public.tasks.has_time is
  'false: due_at guarda só a data, às 00:00 UTC. true: due_at é o instante exato.';
comment on column public.tasks.recurrence is 'RRULE (subconjunto). Exige prazo.';

create index tasks_open_by_due on public.tasks (user_id, due_at)
  where deleted_at is null and completed_at is null;
create index tasks_by_workspace on public.tasks (user_id, workspace_id) where deleted_at is null;
create index tasks_by_parent on public.tasks (parent_id) where parent_id is not null;

create trigger tasks_timestamps
  before insert or update on public.tasks
  for each row execute function public.set_timestamps();

alter table public.tasks enable row level security;

create policy "dono lê" on public.tasks
  for select to authenticated using (user_id = (select auth.uid()));
create policy "dono cria" on public.tasks
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "dono altera" on public.tasks
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy "dono apaga" on public.tasks
  for delete to authenticated using (user_id = (select auth.uid()));

revoke all on public.tasks from anon, authenticated;
grant select, insert, update, delete on public.tasks to authenticated;

-- Visualizações salvas -------------------------------------------------------

create table public.saved_views (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  entity text not null check (entity in ('tasks')),
  name text not null check (char_length(btrim(name)) between 1 and 60),
  filters jsonb not null default '{}' check (jsonb_typeof(filters) = 'object'),
  position double precision not null default 0,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index saved_views_by_entity on public.saved_views (user_id, entity, position)
  where deleted_at is null;

create trigger saved_views_timestamps
  before insert or update on public.saved_views
  for each row execute function public.set_timestamps();

alter table public.saved_views enable row level security;

create policy "dono lê" on public.saved_views
  for select to authenticated using (user_id = (select auth.uid()));
create policy "dono cria" on public.saved_views
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "dono altera" on public.saved_views
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy "dono apaga" on public.saved_views
  for delete to authenticated using (user_id = (select auth.uid()));

revoke all on public.saved_views from anon, authenticated;
grant select, insert, update, delete on public.saved_views to authenticated;

-- Espaço com tarefas não vai para a lixeira ---------------------------------

create function public.guard_workspace_delete()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if new.deleted_at is not null and old.deleted_at is null and exists (
    select 1 from public.tasks
     where workspace_id = new.id and deleted_at is null and completed_at is null
  ) then
    raise exception 'espaço com tarefas abertas'
      using errcode = 'P0001', hint = 'workspace_has_items';
  end if;
  return new;
end;
$$;

create trigger workspaces_guard_delete
  before update of deleted_at on public.workspaces
  for each row execute function public.guard_workspace_delete();
