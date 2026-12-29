-- Estudos: cursos com aulas, tempo estudado e o vínculo com o calendário, as tarefas e as notas.
--
-- As aulas ficam em jsonb, dentro do curso: colar cem aulas ou marcar uma, sem internet, é uma
-- alteração só na fila do aparelho. O app junta a lista aula a aula quando dois aparelhos mexem.
--
-- lessons: [{ id, module, title, done_at, prior? }]
--   module:  título do módulo ("" = curso sem módulos); aulas seguidas com o mesmo título.
--   done_at: quando foi concluída, ou null.
--   prior:   já estava feita quando o curso entrou no app. Conta no progresso, não no ritmo.
--
-- Bloco de estudo é um evento do calendário com course_id; prova ou entrega é uma tarefa com
-- prazo e course_id. Nada é copiado para cá.

-- Cursos ------------------------------------------------------------------------

create function public.valid_lessons(p_lessons jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select case when jsonb_typeof(p_lessons) = 'array' then
    jsonb_array_length(p_lessons) <= 500
    and not jsonb_path_exists(p_lessons, '$[*] ? (!(
      @.id.type() == "string" && @.id like_regex "^[0-9a-f-]{36}$"
      && @.module.type() == "string" && !(@.module like_regex "^.{121}")
      && @.title.type() == "string" && @.title like_regex "[^[:space:]]" && !(@.title like_regex "^.{201}")
      && (@.done_at.type() == "null" || @.done_at.type() == "string")
    ))')
  else false end;
$$;

revoke execute on function public.valid_lessons(jsonb) from public, anon;
grant execute on function public.valid_lessons(jsonb) to authenticated, service_role;

create table public.study_courses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  workspace_id uuid not null,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  kind text not null default 'online' check (kind in ('online', 'live', 'college', 'book', 'other')),
  art text not null default 'livros' check (art in ('livros', 'blocos', 'fone', 'banco')),
  lessons jsonb not null default '[]' check (public.valid_lessons(lessons)),
  position double precision not null default 0,
  archived_at timestamptz,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint study_courses_owner unique (id, user_id),
  constraint study_courses_workspace_fk foreign key (workspace_id, user_id)
    references public.workspaces (id, user_id)
);

comment on table public.study_courses is
  'Cursos. O progresso é a conta das aulas com done_at; nenhuma porcentagem é digitada.';

create index study_courses_active on public.study_courses (user_id, position) where deleted_at is null;

-- Tempo de estudo -----------------------------------------------------------------

create table public.study_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  course_id uuid not null,
  lesson_id uuid,
  started_at timestamptz not null default now(),
  paused_at timestamptz,
  paused_ms bigint not null default 0 check (paused_ms >= 0),
  finished_at timestamptz,
  completed boolean not null default false,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint study_sessions_course_fk foreign key (course_id, user_id)
    references public.study_courses (id, user_id),
  constraint study_sessions_when check (finished_at is null or finished_at >= started_at)
);

comment on table public.study_sessions is
  'Uma vez estudando (em andamento sem finished_at). Tempo = fim − início − pausas.';
comment on column public.study_sessions.lesson_id is
  'Aula dentro de study_courses.lessons. Nulo: estudo sem aula escolhida.';
comment on column public.study_sessions.completed is
  'A aula foi concluída nesta vez. Falso: guardou só o tempo.';

create index study_sessions_recent on public.study_sessions (user_id, started_at desc, id)
  where deleted_at is null;

create trigger study_courses_timestamps
  before insert or update on public.study_courses
  for each row execute function public.set_timestamps();
create trigger study_sessions_timestamps
  before insert or update on public.study_sessions
  for each row execute function public.set_timestamps();

-- RLS --------------------------------------------------------------------------

alter table public.study_courses enable row level security;
alter table public.study_sessions enable row level security;

create policy "dono lê" on public.study_courses
  for select to authenticated using (user_id = (select auth.uid()));
create policy "dono cria" on public.study_courses
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "dono altera" on public.study_courses
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "dono apaga" on public.study_courses
  for delete to authenticated using (user_id = (select auth.uid()));

create policy "dono lê" on public.study_sessions
  for select to authenticated using (user_id = (select auth.uid()));
create policy "dono cria" on public.study_sessions
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "dono altera" on public.study_sessions
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "dono apaga" on public.study_sessions
  for delete to authenticated using (user_id = (select auth.uid()));

revoke all on public.study_courses, public.study_sessions from anon, authenticated;
grant select, insert, update, delete on public.study_courses, public.study_sessions to authenticated;

-- Bloco de estudo (evento) e prova ou entrega (tarefa) ----------------------------------

alter table public.events
  add column course_id uuid,
  add constraint events_course_fk foreign key (course_id, user_id)
    references public.study_courses (id, user_id) on delete set null (course_id);
alter table public.tasks
  add column course_id uuid,
  add constraint tasks_course_fk foreign key (course_id, user_id)
    references public.study_courses (id, user_id) on delete set null (course_id);

create index events_course on public.events (course_id) where course_id is not null;
create index tasks_course on public.tasks (course_id) where course_id is not null;

comment on column public.events.course_id is 'Bloco de estudo deste curso.';
comment on column public.tasks.course_id is 'Prova ou entrega deste curso.';

-- Dúvida é uma anotação que cita o curso ------------------------------------------------

alter table public.entity_links drop constraint entity_links_target_type_check;
alter table public.entity_links add constraint entity_links_target_type_check
  check (target_type in ('task', 'project', 'note', 'course'));

create or replace function public.sync_note_links(p_note_id uuid, p_links jsonb)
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
   where x ->> 'type' in ('task', 'project', 'note', 'course')
     and not (x ->> 'type' = 'note' and (x ->> 'id')::uuid = p_note_id)
  on conflict on constraint entity_links_unique do nothing;
end;
$$;

-- Espaço com curso também não vai para a lixeira -------------------------------------------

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
    )
  ) then
    raise exception 'espaço com itens ativos'
      using errcode = 'P0001', hint = 'workspace_has_items';
  end if;
  return new;
end;
$$;
