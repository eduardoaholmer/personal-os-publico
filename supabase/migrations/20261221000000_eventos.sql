-- Google Agenda · etapa 1: eventos criados no app e a exceção de agenda por tarefa.
--
-- Evento com hora: starts_at e ends_at (instantes). Dia inteiro: starts_on e ends_on
-- (datas, fim inclusivo). O check garante que só o par certo está preenchido.

create table public.events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  workspace_id uuid not null,
  title text not null check (char_length(btrim(title)) between 1 and 300),
  all_day boolean not null default false,
  starts_at timestamptz,
  ends_at timestamptz,
  starts_on date,
  ends_on date,
  location text not null default '' check (char_length(location) <= 500),
  notes text not null default '' check (char_length(notes) <= 20000),
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint events_workspace_fk foreign key (workspace_id, user_id)
    references public.workspaces (id, user_id),
  constraint events_when check (
    (not all_day
      and starts_at is not null and ends_at is not null and ends_at > starts_at
      and starts_on is null and ends_on is null)
    or (all_day
      and starts_on is not null and ends_on is not null and ends_on >= starts_on
      and starts_at is null and ends_at is null)
  )
);

comment on table public.events is 'Eventos criados no app. O espelho no Google fica em calendar_links.';

create index events_by_start on public.events (user_id, starts_at) where deleted_at is null;
create index events_by_day on public.events (user_id, starts_on) where deleted_at is null;

create trigger events_timestamps
  before insert or update on public.events
  for each row execute function public.set_timestamps();

alter table public.events enable row level security;

create policy "dono lê" on public.events
  for select to authenticated using (user_id = (select auth.uid()));
create policy "dono cria" on public.events
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "dono altera" on public.events
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy "dono apaga" on public.events
  for delete to authenticated using (user_id = (select auth.uid()));

revoke all on public.events from anon, authenticated;
grant select, insert, update, delete on public.events to authenticated;

-- Exceção por tarefa ---------------------------------------------------------

alter table public.tasks add column calendar text check (calendar in ('on', 'off'));

comment on column public.tasks.calendar is
  'Vazio segue a preferência gcal_tasks_default. on: "Pôr na agenda". off: "Tirar da agenda".';
