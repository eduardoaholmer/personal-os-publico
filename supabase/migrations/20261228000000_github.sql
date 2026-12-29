-- O GitHub nos projetos: o que está no ar, o que falta publicar e os PRs abertos.
--
-- Cada pessoa tem o seu GitHub App, registrado na conta dela com um clique e só com permissão de leitura.
-- A chave dele fica no Vault. O servidor lê o repositório e guarda aqui um retrato: títulos, datas,
-- contagem de linhas e resultado dos testes. Nunca o conteúdo dos arquivos. O dono só lê; a ligação entre
-- um PR e uma tarefa fica na própria tarefa.

-- O GitHub App de cada pessoa ----------------------------------------------------

create table private.github_apps (
  user_id uuid primary key references auth.users (id) on delete cascade,
  -- Vai no endereço dos avisos do GitHub: diz de quem é o aviso, sem dizer quem é a pessoa.
  id uuid not null unique,
  app_id bigint not null,
  slug text not null,
  html_url text not null,
  key_secret_id uuid not null,
  hook_secret_id uuid not null,
  -- Onde ele está instalado. Nulo: registrado, mas sem acesso a nenhum repositório.
  installation_id bigint,
  account text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table private.github_apps is
  'O GitHub App de cada pessoa. A chave privada e o segredo dos avisos ficam criptografados no Vault.';

-- O repositório de um projeto ------------------------------------------------------

create table public.project_repos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  project_id uuid not null,
  repo_id bigint not null,
  node_id text not null,
  full_name text not null,
  is_private boolean not null default true,
  branch text,
  site_url text check (site_url is null or site_url ~* '^https?://'),
  -- O nome que o GitHub dá às publicações em produção. Nulo: o repositório não publica nada.
  environment text,
  -- O retrato, como a função github o monta (functions/_shared/github/snapshot.ts).
  releases jsonb not null default '[]',
  ahead jsonb not null default '[]',
  pulls jsonb not null default '[]',
  merged jsonb not null default '[]',
  history jsonb not null default '{}',
  -- A última vez que algo andou no repositório: commit, PR ou publicação.
  moved_at timestamptz,
  read_at timestamptz,
  lost_at timestamptz,
  -- Uma leitura por vez. Pedido que chega no meio de uma vira outra logo depois.
  reading_at timestamptz,
  read_again boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint project_repos_one_per_project unique (project_id),
  constraint project_repos_project_fk foreign key (project_id, user_id)
    references public.projects (id, user_id) on delete cascade
);

comment on table public.project_repos is
  'O repositório do GitHub de um projeto e o retrato dele. Só o servidor escreve; o dono lê.';
comment on column public.project_repos.lost_at is 'Desde quando o app não alcança mais o repositório.';

create index project_repos_by_repo on public.project_repos (user_id, repo_id);

create trigger project_repos_timestamps
  before insert or update on public.project_repos
  for each row execute function public.set_timestamps();

alter table public.project_repos enable row level security;

create policy "dono lê" on public.project_repos
  for select to authenticated using (user_id = (select auth.uid()));
create policy "conector: não cria" on public.project_repos as restrictive for insert to authenticated
  with check (((select auth.jwt()) ->> 'client_id') is null);
create policy "conector: não altera" on public.project_repos as restrictive for update to authenticated
  using (((select auth.jwt()) ->> 'client_id') is null);
create policy "conector: não apaga" on public.project_repos as restrictive for delete to authenticated
  using (((select auth.jwt()) ->> 'client_id') is null);

revoke all on public.project_repos from anon, authenticated;
grant select on public.project_repos to authenticated;

-- O PR de uma tarefa -----------------------------------------------------------------

alter table public.tasks
  add column pull_number int check (pull_number > 0),
  add column pull_answered boolean not null default false;

comment on column public.tasks.pull_number is 'O PR desta tarefa, no repositório do projeto dela.';
comment on column public.tasks.pull_answered is
  'O PR foi ao ar e a pessoa já disse que a tarefa ainda não está pronta: não pergunta de novo.';

-- O número só vale dentro do repositório do projeto: em outro projeto seria outro PR.
create function private.tasks_drop_pull()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.pull_number is not distinct from old.pull_number then
    new.pull_number := null;
    new.pull_answered := false;
  end if;
  return new;
end;
$$;

create trigger tasks_drop_pull
  before update of project_id on public.tasks
  for each row when (old.pull_number is not null and new.project_id is distinct from old.project_id)
  execute function private.tasks_drop_pull();

create function private.github_drop_pulls(p_user uuid, p_project uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.tasks set pull_number = null, pull_answered = false
   where user_id = p_user and project_id = p_project and pull_number is not null;
$$;

-- Servidor ------------------------------------------------------------------------------

create function public.github_save_app(p_user uuid, p_id uuid, p_app jsonb, p_key text, p_hook_secret text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.github_forget_app(p_user);
  insert into private.github_apps (user_id, id, app_id, slug, html_url, key_secret_id, hook_secret_id)
  values (
    p_user, p_id, (p_app ->> 'app_id')::bigint, p_app ->> 'slug', p_app ->> 'html_url',
    vault.create_secret(p_key, 'github_key_' || p_id::text, 'Chave do GitHub App'),
    vault.create_secret(p_hook_secret, 'github_hook_' || p_id::text, 'Segredo dos avisos do GitHub')
  );
end;
$$;

-- O app foi apagado no GitHub, ou outro toma o lugar: as chaves vão junto.
create function public.github_forget_app(p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_app private.github_apps;
begin
  delete from private.github_apps where user_id = p_user returning * into v_app;
  if not found then
    return;
  end if;
  delete from vault.secrets where id in (v_app.key_secret_id, v_app.hook_secret_id);
  update public.project_repos set lost_at = coalesce(lost_at, now()) where user_id = p_user;
end;
$$;

-- Pela pessoa ou pelo id que vem no endereço do aviso.
create function public.github_app(p_user uuid default null, p_id uuid default null)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'user_id', a.user_id, 'id', a.id, 'app_id', a.app_id, 'slug', a.slug,
    'installation_id', a.installation_id, 'account', a.account,
    'key', k.decrypted_secret, 'hook_secret', h.decrypted_secret
  )
    from private.github_apps a
    join vault.decrypted_secrets k on k.id = a.key_secret_id
    join vault.decrypted_secrets h on h.id = a.hook_secret_id
   where a.user_id = p_user or a.id = p_id;
$$;

-- Sem instalação, o app não alcança nada: os repositórios ligados ficam sem acesso.
create function public.github_set_installation(p_user uuid, p_installation bigint, p_account text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update private.github_apps
     set installation_id = p_installation, account = p_account, updated_at = now()
   where user_id = p_user;
  if p_installation is null then
    update public.project_repos set lost_at = coalesce(lost_at, now()) where user_id = p_user;
  end if;
end;
$$;

-- Liga ou troca. O retrato do repositório anterior sai inteiro.
create function public.github_link(p_user uuid, p_project uuid, p_repo jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old bigint;
begin
  if not exists (
    select 1 from public.projects where id = p_project and user_id = p_user and deleted_at is null
  ) then
    raise exception 'projeto desconhecido' using errcode = 'P0002';
  end if;
  select repo_id into v_old from public.project_repos where project_id = p_project;
  if v_old = (p_repo ->> 'repo_id')::bigint then
    update public.project_repos set lost_at = null where project_id = p_project;
    return;
  end if;
  if v_old is not null then
    delete from public.project_repos where project_id = p_project;
    perform private.github_drop_pulls(p_user, p_project);
  end if;
  insert into public.project_repos (user_id, project_id, repo_id, node_id, full_name, is_private)
  values (p_user, p_project, (p_repo ->> 'repo_id')::bigint, p_repo ->> 'node_id',
    p_repo ->> 'full_name', (p_repo ->> 'is_private')::boolean);
end;
$$;

-- Reserva o que vai ser lido agora. Sem pessoa: o que está há muito tempo sem ler, de todo mundo.
-- Quem já está sendo lido é lido de novo em seguida, menos quando o pedido aceita um retrato recente.
-- Uma leitura esquecida pela metade volta a valer depois de um minuto.
create function public.github_claim(
  p_user uuid default null, p_project uuid default null, p_repo bigint default null, p_min_age int default 0
)
returns table (
  id uuid, user_id uuid, node_id text, environment text, history jsonb, claim timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  update public.project_repos r set read_again = true
   where p_min_age = 0 and r.user_id = p_user
     and (p_project is null or r.project_id = p_project)
     and (p_repo is null or r.repo_id = p_repo)
     and r.reading_at > clock_timestamp() - interval '1 minute';
  return query
    update public.project_repos r
       set reading_at = clock_timestamp(), read_again = false
      where r.id in (
        select c.id from public.project_repos c
          join private.github_apps a on a.user_id = c.user_id and a.installation_id is not null
         where (p_user is null or c.user_id = p_user)
           and (p_project is null or c.project_id = p_project)
           and (p_repo is null or c.repo_id = p_repo)
           and (c.read_at is null or c.read_at <= clock_timestamp() - make_interval(secs => p_min_age))
           and (c.reading_at is null or c.reading_at <= clock_timestamp() - interval '1 minute')
           and (p_user is not null or c.lost_at is null)
         order by c.read_at nulls first
         limit 30
         for update of c skip locked
      )
    returning r.id, r.user_id, r.node_id, r.environment, r.history, r.reading_at;
end;
$$;

-- Grava o retrato. Se algo mudou durante a leitura, devolve a reserva da próxima.
create function public.github_save(p_id uuid, p_claim timestamptz, p_data jsonb)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_next timestamptz;
begin
  update public.project_repos
     set full_name = p_data ->> 'full_name',
         is_private = (p_data ->> 'is_private')::boolean,
         branch = p_data ->> 'branch',
         site_url = p_data ->> 'site_url',
         environment = p_data ->> 'environment',
         releases = p_data -> 'releases',
         ahead = p_data -> 'ahead',
         pulls = p_data -> 'pulls',
         merged = p_data -> 'merged',
         history = p_data -> 'history',
         moved_at = (p_data ->> 'moved_at')::timestamptz,
         read_at = p_claim,
         lost_at = null,
         reading_at = case when read_again then clock_timestamp() end,
         read_again = false
   where id = p_id and reading_at = p_claim
  returning reading_at into v_next;
  return v_next;
end;
$$;

-- Não deu para ler. `p_lost`: o repositório sumiu ou o acesso foi retirado.
create function public.github_release(p_id uuid, p_claim timestamptz, p_lost boolean)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.project_repos
     set reading_at = null, read_again = false,
         lost_at = case when p_lost then coalesce(lost_at, now()) else lost_at end
   where id = p_id and reading_at = p_claim;
$$;

revoke execute on function
  public.github_save_app(uuid, uuid, jsonb, text, text), public.github_forget_app(uuid),
  public.github_app(uuid, uuid), public.github_set_installation(uuid, bigint, text),
  public.github_link(uuid, uuid, jsonb), public.github_claim(uuid, uuid, bigint, int),
  public.github_save(uuid, timestamptz, jsonb), public.github_release(uuid, timestamptz, boolean)
  from public, anon, authenticated;
grant execute on function
  public.github_save_app(uuid, uuid, jsonb, text, text), public.github_forget_app(uuid),
  public.github_app(uuid, uuid), public.github_set_installation(uuid, bigint, text),
  public.github_link(uuid, uuid, jsonb), public.github_claim(uuid, uuid, bigint, int),
  public.github_save(uuid, timestamptz, jsonb), public.github_release(uuid, timestamptz, boolean)
  to service_role;

-- App ----------------------------------------------------------------------------------------

create function public.github_status()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.refuse_connector();
  return coalesce(
    (select jsonb_build_object('connected', installation_id is not null, 'account', account,
                               'app_url', html_url)
       from private.github_apps where user_id = (select auth.uid())),
    jsonb_build_object('connected', false, 'account', null, 'app_url', null)
  );
end;
$$;

comment on function public.github_status() is
  'Se o GitHub está conectado, em qual conta e onde o app fica registrado. Nunca a chave.';

create function public.github_unlink(p_project uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
begin
  perform private.refuse_connector();
  delete from public.project_repos where project_id = p_project and user_id = v_user;
  if found then
    perform private.github_drop_pulls(v_user, p_project);
  end if;
end;
$$;

comment on function public.github_unlink(uuid) is
  'Desliga o repositório do projeto. No GitHub não muda nada.';

revoke execute on function public.github_status(), public.github_unlink(uuid) from public, anon;
grant execute on function public.github_status(), public.github_unlink(uuid) to authenticated;

-- De hora em hora ---------------------------------------------------------------------------

-- Os avisos do GitHub chegam na hora. Esta volta é para o que se perdeu no caminho.
create function private.github_tick()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_url text;
  v_secret text;
begin
  if not exists (
    select 1 from public.project_repos r
      join private.github_apps a on a.user_id = r.user_id and a.installation_id is not null
     where r.lost_at is null
  ) then
    return;
  end if;
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'calendar_sync_url';
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'calendar_sync_secret';
  if v_url is null or v_secret is null then
    return;
  end if;
  perform net.http_post(
    url := regexp_replace(v_url, '/calendar-sync/?$', '/github/round'),
    body := '{}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-sync-secret', v_secret),
    timeout_milliseconds := 5000
  );
end;
$$;

select cron.schedule('github-tick', '23 * * * *', $$select private.github_tick()$$);

revoke execute on all functions in schema private from public, anon, authenticated;
revoke all on private.github_apps from public, anon, authenticated;
