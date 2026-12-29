-- Biblioteca: os links guardados para ler e os atalhos para os sites de todo dia.
--
-- São a mesma coisa (um endereço com nome) usada de dois jeitos, por isso uma tabela só.
-- O link lido fica guardado com a data; é dela que sai a estante dos últimos meses.

create table public.saved_links (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  workspace_id uuid not null,
  kind text not null default 'read' check (kind in ('read', 'shortcut')),
  -- Só endereço da web: "javascript:" e parecidos rodariam código ao tocar.
  url text not null check (url ~* '^https?://[^[:space:]]+$' and char_length(url) <= 2000),
  title text not null check (char_length(btrim(title)) between 1 and 300),
  notes text not null default '' check (char_length(notes) <= 2000),
  read_at timestamptz,
  position double precision not null default 0,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint saved_links_workspace_fk foreign key (workspace_id, user_id)
    references public.workspaces (id, user_id),
  constraint saved_links_shortcut_unread check (kind = 'read' or read_at is null)
);

comment on table public.saved_links is 'Links para ler (kind read) e atalhos (kind shortcut).';
comment on column public.saved_links.read_at is 'Quando foi lido. Nulo: ainda está na pilha.';
comment on column public.saved_links.position is 'Ordem dos atalhos.';

create index saved_links_active on public.saved_links (user_id, created_at) where deleted_at is null;

create trigger saved_links_timestamps
  before insert or update on public.saved_links
  for each row execute function public.set_timestamps();

-- RLS --------------------------------------------------------------------------

alter table public.saved_links enable row level security;

create policy "dono lê" on public.saved_links
  for select to authenticated using (user_id = (select auth.uid()));
create policy "dono cria" on public.saved_links
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "dono altera" on public.saved_links
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "dono apaga" on public.saved_links
  for delete to authenticated using (user_id = (select auth.uid()));

revoke all on public.saved_links from anon, authenticated;
grant select, insert, update, delete on public.saved_links to authenticated;

-- Espaço com link por ler ou atalho também não vai para a lixeira ----------------------------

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
    ) or exists (
      select 1 from public.saved_links
       where workspace_id = new.id and deleted_at is null and read_at is null
    )
  ) then
    raise exception 'espaço com itens ativos'
      using errcode = 'P0001', hint = 'workspace_has_items';
  end if;
  return new;
end;
$$;
