-- Etapa 3 · espaços padrão no primeiro acesso.
--
-- Cria Pessoal, Trabalho, Projetos pessoais e Estudos uma única vez por conta. A marca
-- fica em profiles.preferences.workspaces_seeded_at: se a pessoa apagar todos os espaços
-- depois, eles não voltam sozinhos. O lock no perfil evita criar em dobro quando dois
-- aparelhos abrem o app ao mesmo tempo.

create function public.seed_default_workspaces()
returns setof public.workspaces
language plpgsql
security invoker
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  already_seeded boolean;
begin
  if uid is null then
    raise exception 'sem sessão' using errcode = '42501';
  end if;

  select preferences ? 'workspaces_seeded_at'
    into already_seeded
    from public.profiles
   where id = uid
     for update;

  if already_seeded is null then
    raise exception 'perfil não encontrado' using errcode = 'P0002';
  end if;

  if not already_seeded then
    insert into public.workspaces (name, color, icon, position)
    values
      ('Pessoal', 'cyan', 'home', 1),
      ('Trabalho', 'blue', 'briefcase', 2),
      ('Projetos pessoais', 'violet', 'code', 3),
      ('Estudos', 'magenta', 'book', 4);

    update public.profiles
       set preferences = preferences || jsonb_build_object('workspaces_seeded_at', now())
     where id = uid;
  end if;

  return query
    select * from public.workspaces
     where user_id = uid and deleted_at is null
     order by position;
end;
$$;

comment on function public.seed_default_workspaces() is
  'Primeiro acesso: cria os quatro espaços padrão uma vez e devolve os espaços da conta.';

revoke execute on function public.seed_default_workspaces() from public, anon;
grant execute on function public.seed_default_workspaces() to authenticated;

-- Preferências: mescla no servidor, para dois aparelhos não apagarem as chaves um do outro.
create function public.merge_profile_preferences(patch jsonb)
returns public.profiles
language sql
security invoker
set search_path = ''
as $$
  update public.profiles
     set preferences = preferences || patch
   where id = (select auth.uid())
  returning *;
$$;

comment on function public.merge_profile_preferences(jsonb) is
  'Junta as chaves de patch às preferências do perfil de quem chama.';

revoke execute on function public.merge_profile_preferences(jsonb) from public, anon;
grant execute on function public.merge_profile_preferences(jsonb) to authenticated;
