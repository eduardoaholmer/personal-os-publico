-- Etapa 9 · histórico (activity).
--
-- Guarda o que não pode sumir sem rastro. Por enquanto: a versão descartada quando o mesmo
-- campo mudou em dois aparelhos e a pessoa escolheu uma (Estados 05).
-- data: {"choice": "mine" | "theirs", "kept": {...}, "discarded": {...}}

create table public.activity (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  entity_type text not null check (char_length(entity_type) between 1 and 40),
  entity_id uuid not null,
  action text not null check (char_length(action) between 1 and 40),
  data jsonb not null default '{}' check (jsonb_typeof(data) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index activity_entity_idx on public.activity (user_id, entity_type, entity_id, created_at desc);

create trigger activity_timestamps
  before insert or update on public.activity
  for each row execute function public.set_timestamps();

alter table public.activity enable row level security;
create policy "dono lê" on public.activity
  for select to authenticated using (user_id = (select auth.uid()));
create policy "dono cria" on public.activity
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "dono altera" on public.activity
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy "dono apaga" on public.activity
  for delete to authenticated using (user_id = (select auth.uid()));
revoke all on public.activity from anon, authenticated;
grant select, insert, update, delete on public.activity to authenticated;
