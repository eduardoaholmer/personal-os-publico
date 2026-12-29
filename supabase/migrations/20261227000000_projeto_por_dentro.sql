-- O projeto por dentro: as decisões e os arquivos de cada projeto.
--
-- O roadmap não tem tabela: sai das tarefas, dos marcos e das decisões. As notas ligadas são as mesmas
-- de Anotações, e os links continuam em projects.links.

-- Decisões ---------------------------------------------------------------------

create table public.project_decisions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  project_id uuid not null,
  milestone_id uuid,
  question text not null check (char_length(btrim(question)) between 1 and 300),
  options text[] not null default '{}' check (cardinality(options) <= 12),
  -- O texto da opção escolhida, e não a posição dela: a lista pode mudar de ordem.
  choice text,
  reason text not null default '' check (char_length(reason) <= 2000),
  due_on date,
  decided_at timestamptz,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint project_decisions_choice_listed check (choice is null or choice = any (options)),
  constraint project_decisions_choice_dated check ((choice is null) = (decided_at is null)),
  constraint project_decisions_project_fk foreign key (project_id, user_id)
    references public.projects (id, user_id) on delete cascade,
  -- O marco precisa ser do mesmo projeto.
  constraint project_decisions_milestone_fk foreign key (milestone_id, project_id, user_id)
    references public.milestones (id, project_id, user_id)
    on update cascade on delete set null (milestone_id)
);

comment on table public.project_decisions is 'Uma dúvida do projeto, as opções e a que foi escolhida.';
comment on column public.project_decisions.due_on is 'Decidir até este dia.';
comment on column public.project_decisions.decided_at is 'Quando foi decidida. Nulo: ainda em aberto.';

create index project_decisions_by_project on public.project_decisions (project_id) where deleted_at is null;

create trigger project_decisions_timestamps
  before insert or update on public.project_decisions
  for each row execute function public.set_timestamps();

alter table public.project_decisions enable row level security;

create policy "dono lê" on public.project_decisions
  for select to authenticated using (user_id = (select auth.uid()));
create policy "dono cria" on public.project_decisions
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "dono altera" on public.project_decisions
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "dono apaga" on public.project_decisions
  for delete to authenticated using (user_id = (select auth.uid()));

revoke all on public.project_decisions from anon, authenticated;
grant select, insert, update, delete on public.project_decisions to authenticated;

-- Arquivos -----------------------------------------------------------------------

create table public.project_files (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  project_id uuid not null,
  name text not null check (char_length(btrim(name)) between 1 and 200),
  mime text not null default '' check (char_length(mime) <= 200),
  size_bytes bigint not null check (size_bytes between 1 and 52428800),
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint project_files_project_fk foreign key (project_id, user_id)
    references public.projects (id, user_id) on delete cascade
);

comment on table public.project_files is 'Arquivos de um projeto. O conteúdo fica no bucket project-files, em dono/id.';
comment on column public.project_files.deleted_at is
  'Excluído. O app apaga o conteúdo de vez depois de sete dias, ou antes se faltar espaço.';

create index project_files_active on public.project_files (user_id, created_at) where deleted_at is null;

create trigger project_files_timestamps
  before insert or update on public.project_files
  for each row execute function public.set_timestamps();

alter table public.project_files enable row level security;

create policy "dono lê" on public.project_files
  for select to authenticated using (user_id = (select auth.uid()));
create policy "dono cria" on public.project_files
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "dono altera" on public.project_files
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "dono apaga" on public.project_files
  for delete to authenticated using (user_id = (select auth.uid()));

revoke all on public.project_files from anon, authenticated;
grant select, insert, update, delete on public.project_files to authenticated;

-- O bucket é fechado: só abre com um endereço assinado, que vence. 50 MB é o teto do plano grátis.
insert into storage.buckets (id, name, public, file_size_limit)
values ('project-files', 'project-files', false, 52428800)
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit;

-- Cada pessoa só mexe na própria pasta, que tem o nome do id dela.
create policy "arquivos de projeto: dono lê" on storage.objects
  for select to authenticated
  using (bucket_id = 'project-files' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "arquivos de projeto: dono envia" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'project-files' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "arquivos de projeto: dono apaga" on storage.objects
  for delete to authenticated
  using (bucket_id = 'project-files' and (storage.foldername(name))[1] = (select auth.uid())::text);
