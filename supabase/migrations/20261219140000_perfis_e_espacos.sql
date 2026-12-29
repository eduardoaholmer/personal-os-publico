-- Etapa 1 · perfis, espaços, datas automáticas e RLS.
--
-- Regras que valem para toda tabela daqui em diante:
--   * id uuid gerado no cliente (o default é só uma rede de segurança);
--   * user_id uuid not null default auth.uid(), com RLS de select/insert/update/delete;
--   * created_at e updated_at em UTC, mantidos pelo banco (updated_at é a versão
--     que a sincronização usa para detectar conflito);
--   * exclusão lógica com deleted_at quando a linha pode ir para a lixeira;
--   * acesso pela API só para o papel authenticated, com GRANT explícito.

-- Datas automáticas ---------------------------------------------------------

-- Mantém created_at fixo e carimba updated_at com a hora do servidor, mesmo que o
-- cliente mande outro valor.
create function public.set_timestamps()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    new.created_at := old.created_at;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

-- Perfis --------------------------------------------------------------------
-- Uma linha por usuário. O id é o próprio auth.users.id, por isso aqui ele faz
-- o papel de user_id.

create table public.profiles (
  id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  display_name text check (char_length(display_name) between 1 and 80),
  timezone text not null default 'America/Sao_Paulo',
  -- 0 = domingo, 1 = segunda (padrão do calendário desenhado) … 6 = sábado
  week_start smallint not null default 1 check (week_start between 0 and 6),
  preferences jsonb not null default '{}'::jsonb check (jsonb_typeof(preferences) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.profiles is 'Preferências de cada usuário. Criado automaticamente no cadastro.';

create trigger profiles_set_timestamps
  before insert or update on public.profiles
  for each row execute function public.set_timestamps();

alter table public.profiles enable row level security;

create policy "dono lê" on public.profiles
  for select to authenticated using (id = (select auth.uid()));
create policy "dono cria" on public.profiles
  for insert to authenticated with check (id = (select auth.uid()));
create policy "dono altera" on public.profiles
  for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy "dono apaga" on public.profiles
  for delete to authenticated using (id = (select auth.uid()));

revoke all on table public.profiles from anon, authenticated;
grant select, insert, update, delete on table public.profiles to authenticated;

-- Cria o perfil assim que a conta nasce (primeiro link mágico).
create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id) values (new.id) on conflict (id) do nothing;
  return new;
end;
$$;

revoke execute on function public.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Espaços -------------------------------------------------------------------
-- Pessoal, Trabalho, Projetos pessoais, Estudos… Tarefas, projetos, notas e
-- eventos sempre pertencem a um espaço.

create table public.workspaces (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 60),
  -- Nome de uma cor da identidade (tokens.css), nunca um hex.
  color text not null default 'blue' check (color in ('blue', 'cyan', 'violet', 'magenta')),
  icon text check (char_length(icon) between 1 and 40),
  -- Ordem manual; números fracionários permitem inserir entre dois itens sem renumerar.
  position double precision not null default 0,
  archived_at timestamptz,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.workspaces is 'Espaços de vida e trabalho. Todo conteúdo pertence a um espaço.';

create index workspaces_user_position_idx
  on public.workspaces (user_id, position)
  where deleted_at is null;

create trigger workspaces_set_timestamps
  before insert or update on public.workspaces
  for each row execute function public.set_timestamps();

alter table public.workspaces enable row level security;

create policy "dono lê" on public.workspaces
  for select to authenticated using (user_id = (select auth.uid()));
create policy "dono cria" on public.workspaces
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "dono altera" on public.workspaces
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "dono apaga" on public.workspaces
  for delete to authenticated using (user_id = (select auth.uid()));

revoke all on table public.workspaces from anon, authenticated;
grant select, insert, update, delete on table public.workspaces to authenticated;
