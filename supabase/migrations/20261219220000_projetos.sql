-- Etapa 6 · projetos e marcos.
--
-- Progresso nunca é digitado: vem dos marcos concluídos ou, sem marcos, das tarefas
-- concluídas (calculado na tela). Arquivar tira o projeto das listas ativas sem apagar.

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  workspace_id uuid not null,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  description text not null default '' check (char_length(description) <= 2000),
  status text not null default 'active' check (status in ('planning', 'active', 'paused', 'done')),
  stack text[] not null default '{}' check (cardinality(stack) <= 20),
  -- [{ "label": "Repositório", "url": "https://…" }]
  links jsonb not null default '[]' check (jsonb_typeof(links) = 'array'),
  -- Limite de cartões em "Em andamento". Nulo: sem limite.
  wip_limit integer check (wip_limit between 1 and 99),
  position double precision not null default 0,
  archived_at timestamptz,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint projects_id_user_key unique (id, user_id),
  -- Tarefas apontam para (projeto, espaço, dono): mudar o espaço do projeto leva as tarefas junto.
  constraint projects_id_workspace_user_key unique (id, workspace_id, user_id),
  constraint projects_workspace_fk foreign key (workspace_id, user_id)
    references public.workspaces (id, user_id)
);

create index projects_active on public.projects (user_id, position)
  where deleted_at is null and archived_at is null;

create trigger projects_timestamps
  before insert or update on public.projects
  for each row execute function public.set_timestamps();

alter table public.projects enable row level security;

create policy "dono lê" on public.projects
  for select to authenticated using (user_id = (select auth.uid()));
create policy "dono cria" on public.projects
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "dono altera" on public.projects
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy "dono apaga" on public.projects
  for delete to authenticated using (user_id = (select auth.uid()));

revoke all on public.projects from anon, authenticated;
grant select, insert, update, delete on public.projects to authenticated;

-- Marcos ---------------------------------------------------------------------

create table public.milestones (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  project_id uuid not null,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  due_on date,
  completed_at timestamptz,
  position double precision not null default 0,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint milestones_id_project_user_key unique (id, project_id, user_id),
  constraint milestones_project_fk foreign key (project_id, user_id)
    references public.projects (id, user_id) on delete cascade
);

create index milestones_by_project on public.milestones (project_id, position)
  where deleted_at is null;

create trigger milestones_timestamps
  before insert or update on public.milestones
  for each row execute function public.set_timestamps();

alter table public.milestones enable row level security;

create policy "dono lê" on public.milestones
  for select to authenticated using (user_id = (select auth.uid()));
create policy "dono cria" on public.milestones
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "dono altera" on public.milestones
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy "dono apaga" on public.milestones
  for delete to authenticated using (user_id = (select auth.uid()));

revoke all on public.milestones from anon, authenticated;
grant select, insert, update, delete on public.milestones to authenticated;

-- Tarefas ligadas a projeto e marco -----------------------------------------

-- A tarefa fica no mesmo espaço do projeto (e acompanha se o projeto mudar de espaço).
alter table public.tasks add constraint tasks_project_fk
  foreign key (project_id, workspace_id, user_id)
  references public.projects (id, workspace_id, user_id)
  on update cascade on delete set null (project_id);

-- O marco precisa ser do mesmo projeto da tarefa.
alter table public.tasks add constraint tasks_milestone_fk
  foreign key (milestone_id, project_id, user_id)
  references public.milestones (id, project_id, user_id)
  on update cascade on delete set null (milestone_id);

create index tasks_by_project on public.tasks (project_id) where project_id is not null;

-- Espaço com tarefas abertas ou projetos ativos não vai para a lixeira ------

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
    )
  ) then
    raise exception 'espaço com itens ativos'
      using errcode = 'P0001', hint = 'workspace_has_items';
  end if;
  return new;
end;
$$;
