-- Ideias: anotadas em uma linha, avaliadas aos poucos, até virar projeto ou tarefa.
--
-- looked_at é a última vez em que a pessoa decidiu algo sobre a ideia (anotou, mudou de etapa ou
-- deixou para depois). É dele que sai o "parada há N dias"; editar o texto não conta.
-- A ideia que virou projeto ou tarefa fica guardada com o vínculo; o andamento é lido de lá.

create table public.ideas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  workspace_id uuid not null,
  title text not null check (char_length(btrim(title)) between 1 and 300),
  notes text not null default '' check (char_length(notes) <= 10000),
  stage text not null default 'captured' check (stage in ('captured', 'evaluating', 'planned')),
  looked_at timestamptz not null default now(),
  project_id uuid,
  task_id uuid,
  became_at timestamptz,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint ideas_workspace_fk foreign key (workspace_id, user_id)
    references public.workspaces (id, user_id),
  constraint ideas_project_fk foreign key (project_id, user_id)
    references public.projects (id, user_id) on delete set null (project_id),
  constraint ideas_task_fk foreign key (task_id, user_id)
    references public.tasks (id, user_id) on delete set null (task_id),
  constraint ideas_became_one check (project_id is null or task_id is null),
  constraint ideas_became_when check (became_at is not null or (project_id is null and task_id is null))
);

comment on table public.ideas is 'Ideias por etapa: capturada, em avaliação e planejada.';
comment on column public.ideas.looked_at is 'Última decisão sobre a ideia. Base do "parada há N dias".';
comment on column public.ideas.became_at is 'Quando virou projeto ou tarefa. Nulo: ainda é ideia.';

create index ideas_active on public.ideas (user_id, created_at) where deleted_at is null;
create index ideas_project on public.ideas (project_id) where project_id is not null;
create index ideas_task on public.ideas (task_id) where task_id is not null;

create trigger ideas_timestamps
  before insert or update on public.ideas
  for each row execute function public.set_timestamps();

-- RLS --------------------------------------------------------------------------

alter table public.ideas enable row level security;

create policy "dono lê" on public.ideas
  for select to authenticated using (user_id = (select auth.uid()));
create policy "dono cria" on public.ideas
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "dono altera" on public.ideas
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "dono apaga" on public.ideas
  for delete to authenticated using (user_id = (select auth.uid()));

revoke all on public.ideas from anon, authenticated;
grant select, insert, update, delete on public.ideas to authenticated;

-- Espaço com ideia em aberto também não vai para a lixeira ----------------------------------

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
    ) or exists (
      select 1 from public.study_courses
       where workspace_id = new.id and deleted_at is null and archived_at is null
    ) or exists (
      select 1 from public.ideas
       where workspace_id = new.id and deleted_at is null and became_at is null
    )
  ) then
    raise exception 'espaço com itens ativos'
      using errcode = 'P0001', hint = 'workspace_has_items';
  end if;
  return new;
end;
$$;
