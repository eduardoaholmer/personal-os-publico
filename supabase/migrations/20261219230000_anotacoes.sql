-- Etapa 7 · anotações, pastas e vínculos entre itens.
--
-- O conteúdo da nota é Markdown. Vínculos ficam no próprio texto como links com esquema
-- interno ([Título](tarefa:<id>), projeto:<id>, nota:<id>) e são espelhados em entity_links
-- a cada salvamento, para os "Mencionada em" lerem rápido.

create table public.note_folders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  workspace_id uuid not null,
  name text not null check (char_length(btrim(name)) between 1 and 60),
  position double precision not null default 0,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint note_folders_id_workspace_user_key unique (id, workspace_id, user_id),
  constraint note_folders_workspace_fk foreign key (workspace_id, user_id)
    references public.workspaces (id, user_id)
);

create index note_folders_by_workspace on public.note_folders (user_id, workspace_id, position)
  where deleted_at is null;

create trigger note_folders_timestamps
  before insert or update on public.note_folders
  for each row execute function public.set_timestamps();

alter table public.note_folders enable row level security;
create policy "dono lê" on public.note_folders
  for select to authenticated using (user_id = (select auth.uid()));
create policy "dono cria" on public.note_folders
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "dono altera" on public.note_folders
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy "dono apaga" on public.note_folders
  for delete to authenticated using (user_id = (select auth.uid()));
revoke all on public.note_folders from anon, authenticated;
grant select, insert, update, delete on public.note_folders to authenticated;

-- Notas -----------------------------------------------------------------------

create table public.notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  workspace_id uuid not null,
  folder_id uuid,
  title text not null default '' check (char_length(title) <= 300),
  content text not null default '' check (char_length(content) <= 200000),
  tags text[] not null default '{}' check (cardinality(tags) <= 30),
  favorite boolean not null default false,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint notes_id_user_key unique (id, user_id),
  constraint notes_workspace_fk foreign key (workspace_id, user_id)
    references public.workspaces (id, user_id),
  -- A pasta é do mesmo espaço da nota; mudar a nota de espaço solta a pasta.
  constraint notes_folder_fk foreign key (folder_id, workspace_id, user_id)
    references public.note_folders (id, workspace_id, user_id)
    on delete set null (folder_id)
);

create index notes_recent on public.notes (user_id, updated_at desc) where deleted_at is null;
create index notes_by_folder on public.notes (folder_id) where folder_id is not null;

create trigger notes_timestamps
  before insert or update on public.notes
  for each row execute function public.set_timestamps();

alter table public.notes enable row level security;
create policy "dono lê" on public.notes
  for select to authenticated using (user_id = (select auth.uid()));
create policy "dono cria" on public.notes
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "dono altera" on public.notes
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy "dono apaga" on public.notes
  for delete to authenticated using (user_id = (select auth.uid()));
revoke all on public.notes from anon, authenticated;
grant select, insert, update, delete on public.notes to authenticated;

-- Vínculos --------------------------------------------------------------------

create table public.entity_links (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  source_type text not null check (source_type in ('note')),
  source_id uuid not null,
  target_type text not null check (target_type in ('task', 'project', 'note')),
  target_id uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint entity_links_unique unique (user_id, source_type, source_id, target_type, target_id),
  constraint entity_links_not_self check (source_type <> target_type or source_id <> target_id)
);

comment on table public.entity_links is
  'Espelho dos vínculos escritos no conteúdo (dado derivado: removido quando o vínculo sai do texto).';

create index entity_links_by_target on public.entity_links (user_id, target_type, target_id);
create index entity_links_by_source on public.entity_links (user_id, source_type, source_id);

create trigger entity_links_timestamps
  before insert or update on public.entity_links
  for each row execute function public.set_timestamps();

alter table public.entity_links enable row level security;
create policy "dono lê" on public.entity_links
  for select to authenticated using (user_id = (select auth.uid()));
create policy "dono cria" on public.entity_links
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "dono altera" on public.entity_links
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy "dono apaga" on public.entity_links
  for delete to authenticated using (user_id = (select auth.uid()));
revoke all on public.entity_links from anon, authenticated;
grant select, insert, update, delete on public.entity_links to authenticated;

-- Troca, de uma vez, os vínculos que saem de uma nota pelos que estão no texto agora.
-- links: [{"type": "task", "id": "<uuid>"}, …]
create function public.sync_note_links(p_note_id uuid, p_links jsonb)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if not exists (select 1 from public.notes where id = p_note_id) then
    raise exception 'nota não encontrada' using errcode = 'P0002';
  end if;

  delete from public.entity_links l
   where l.source_type = 'note' and l.source_id = p_note_id
     and not exists (
       select 1 from jsonb_array_elements(p_links) x
        where x ->> 'type' = l.target_type and (x ->> 'id')::uuid = l.target_id
     );

  insert into public.entity_links (source_type, source_id, target_type, target_id)
  select distinct 'note', p_note_id, x ->> 'type', (x ->> 'id')::uuid
    from jsonb_array_elements(p_links) x
   where x ->> 'type' in ('task', 'project', 'note')
     and not (x ->> 'type' = 'note' and (x ->> 'id')::uuid = p_note_id)
  on conflict on constraint entity_links_unique do nothing;
end;
$$;

revoke all on function public.sync_note_links(uuid, jsonb) from public, anon;
grant execute on function public.sync_note_links(uuid, jsonb) to authenticated;

-- Espaço com notas também não vai para a lixeira ----------------------------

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
    )
  ) then
    raise exception 'espaço com itens ativos'
      using errcode = 'P0001', hint = 'workspace_has_items';
  end if;
  return new;
end;
$$;
