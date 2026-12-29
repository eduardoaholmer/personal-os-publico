-- Lixeira e cópia de segurança.
--
-- Excluir continua sendo lógico (deleted_at). O que muda: tudo o que foi excluído aparece numa lista só,
-- volta com deleted_at = null e some de vez depois de 30 dias. O que já estava na lixeira começa a contar
-- hoje, no dia em que esta migração entra.
--
-- O histórico nunca cai junto: um hábito que conta para uma meta, um curso com horas estudadas, uma ficha
-- com treinos feitos ou um cartão com lançamentos não são apagados enquanto algo depende deles. Eles saem
-- da lixeira e ficam com deleted_at = 'epoch', sem volta, até ninguém mais precisar.

-- O prazo ----------------------------------------------------------------------

-- O dia em que a lixeira passou a ter prazo: o que foi excluído antes conta a partir dele.
do $$
begin
  execute format(
    'create function public.trash_since() returns timestamptz language sql immutable set search_path = '''' as %L',
    format('select %L::timestamptz', now())
  );
end;
$$;

create function public.trash_expires(p_deleted_at timestamptz)
returns timestamptz
language sql
immutable
set search_path = ''
as $$
  select greatest(p_deleted_at, public.trash_since()) + interval '30 days';
$$;

-- As tabelas da lixeira, de quem depende para quem é dependido: nesta ordem dá para apagar todas.
-- Tabela nova com deleted_at entra aqui e em trash_items, ou na lista de marcas do pgTAP: ele cobra.
create function private.trash_tables()
returns text[]
language sql
immutable
set search_path = ''
as $$
  select array[
    'tasks', 'saved_views', 'events', 'project_decisions', 'project_files', 'milestones', 'notes',
    'note_folders', 'ideas', 'saved_links', 'goals', 'habits', 'workout_sessions', 'workouts',
    'study_sessions', 'study_courses', 'food_dishes', 'finance_entries', 'finance_bills',
    'finance_accounts', 'finance_categories', 'projects', 'workspaces'
  ];
$$;

-- A lista ----------------------------------------------------------------------

-- O que está na lixeira de quem pede (o RLS decide). Finanças só com p_finance, e aí só elas.
-- Fica de fora o que volta junto com outro item: a subtarefa de uma tarefa excluída, por exemplo.
create function public.trash_items(p_finance boolean default false)
returns table (
  kind text,
  id uuid,
  workspace_id uuid,
  deleted_at timestamptz,
  expires_at timestamptz,
  item jsonb,
  extra jsonb
)
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v record;
begin
  if (auth.jwt() ->> 'client_id') is not null then
    return;
  end if;
  for v in
    select * from (values
      ('tasks', 'to_jsonb(t)',
       $q$ jsonb_build_object(
             'project', (select p.name from public.projects p where p.id = t.project_id),
             'parent', (select p.title from public.tasks p where p.id = t.parent_id),
             'count', (select count(*) from public.tasks s where s.parent_id = t.id and s.deleted_at is null)) $q$,
       $q$ and not exists (select 1 from public.tasks p where p.id = t.parent_id and p.deleted_at is not null) $q$),
      ('saved_views', 'to_jsonb(t)', '''{}''::jsonb', ''),
      ('events', 'to_jsonb(t)', '''{}''::jsonb', ''),
      ('projects', 'to_jsonb(t)', '''{}''::jsonb', ''),
      ('project_decisions', 'to_jsonb(t)',
       $q$ jsonb_build_object('project', (select p.name from public.projects p where p.id = t.project_id)) $q$,
       $q$ and not exists (select 1 from public.projects p where p.id = t.project_id and p.deleted_at is not null) $q$),
      ('project_files', 'to_jsonb(t)',
       $q$ jsonb_build_object('project', (select p.name from public.projects p where p.id = t.project_id)) $q$,
       $q$ and not exists (select 1 from public.projects p where p.id = t.project_id and p.deleted_at is not null) $q$),
      ('milestones', 'to_jsonb(t)',
       $q$ jsonb_build_object('project', (select p.name from public.projects p where p.id = t.project_id)) $q$,
       $q$ and not exists (select 1 from public.projects p where p.id = t.project_id and p.deleted_at is not null) $q$),
      -- Da nota, só o começo: a lixeira não é lugar de ler o texto inteiro.
      ('notes', 'to_jsonb(t) || jsonb_build_object(''content'', left(t.content, 600))', '''{}''::jsonb',
       $q$ and (btrim(t.title) <> '' or btrim(t.content) <> '') $q$),
      ('note_folders', 'to_jsonb(t)',
       $q$ jsonb_build_object('count',
             (select count(*) from public.notes n where n.folder_id = t.id and n.deleted_at is null)) $q$, ''),
      ('ideas', 'to_jsonb(t)', '''{}''::jsonb', ''),
      ('saved_links', 'to_jsonb(t)', '''{}''::jsonb', ''),
      ('habits', 'to_jsonb(t)',
       $q$ jsonb_build_object('count',
             (select count(*) from public.habit_logs l where l.habit_id = t.id and l.deleted_at is null)) $q$, ''),
      ('goals', 'to_jsonb(t)', '''{}''::jsonb', ''),
      ('workouts', 'to_jsonb(t)', '''{}''::jsonb', ''),
      ('workout_sessions', 'to_jsonb(t)', '''{}''::jsonb', ''),
      ('food_dishes', 'to_jsonb(t)', '''{}''::jsonb', ''),
      ('study_courses', 'to_jsonb(t)', '''{}''::jsonb', ''),
      ('study_sessions', 'to_jsonb(t)',
       $q$ jsonb_build_object('course', (select c.name from public.study_courses c where c.id = t.course_id)) $q$, ''),
      ('workspaces', 'to_jsonb(t)', '''{}''::jsonb', ''),
      ('finance_accounts', 'to_jsonb(t)', '''{}''::jsonb', ''),
      ('finance_categories', 'to_jsonb(t)', '''{}''::jsonb', ''),
      ('finance_bills', 'to_jsonb(t)', '''{}''::jsonb', ''),
      ('finance_entries', 'to_jsonb(t)',
       $q$ jsonb_build_object('category', (select c.name from public.finance_categories c where c.id = t.category_id)) $q$, '')
    ) as s (name, item, extra, only_if)
    where (s.name like 'finance%') = coalesce(p_finance, false)
  loop
    return query execute format(
      $q$ select %L::text, t.id, (to_jsonb(t) ->> 'workspace_id')::uuid, t.deleted_at,
                 public.trash_expires(t.deleted_at), (%s) - 'user_id', (%s) || jsonb_build_object('space_gone',
                   exists (select 1 from public.workspaces w
                            where w.id = (to_jsonb(t) ->> 'workspace_id')::uuid and w.deleted_at is not null))
            from public.%I t
           where t.deleted_at > 'epoch' and public.trash_expires(t.deleted_at) > now() %s $q$,
      v.name, v.item, v.extra, v.name, v.only_if);
  end loop;
end;
$$;

comment on function public.trash_items(boolean) is
  'O que está na lixeira, com o dia em que some de vez. Finanças vêm sozinhas, só quando pedidas.';

-- Excluir de vez ------------------------------------------------------------------

-- Apaga um item que já está na lixeira. Devolve falso se algo ainda depende dele (e aí ele só sai da lista).
create function private.trash_drop(p_user uuid, p_table text, p_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_found boolean;
  v_ids uuid[];
begin
  if not p_table = any (private.trash_tables()) then
    raise exception 'tabela fora da lixeira: %', p_table using errcode = '22023';
  end if;
  execute format(
    'select true from public.%I where id = $1 and user_id = $2 and deleted_at is not null for update', p_table
  ) into v_found using p_id, p_user;
  if v_found is null then
    return false;
  end if;

  v_ids := array[p_id];
  if p_table = 'tasks' then
    v_ids := v_ids || array(select id from public.tasks where parent_id = p_id and user_id = p_user);
  end if;

  begin
    -- Os dias marcados só existem por causa do hábito. Se uma meta conta com eles, o hábito fica.
    if p_table = 'habits' and not exists (select 1 from public.goals where habit_id = p_id) then
      delete from public.habit_logs where habit_id = p_id and user_id = p_user;
    end if;
    execute format('delete from public.%I where id = $1 and user_id = $2', p_table) using p_id, p_user;
  exception when foreign_key_violation then
    execute format(
      'update public.%I set deleted_at = ''epoch'' where id = $1 and user_id = $2 and deleted_at <> ''epoch''', p_table
    ) using p_id, p_user;
    return false;
  end;

  delete from public.entity_links
   where user_id = p_user and (source_id = any (v_ids) or target_id = any (v_ids));
  -- O histórico guarda valores antigos do item: some junto.
  delete from public.activity where user_id = p_user and entity_id = any (v_ids);
  return true;
end;
$$;

-- "Excluir de vez" e "Esvaziar": só o que a pessoa viu na lista, e só o que está na lixeira.
create function public.trash_delete(p_items jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v record;
begin
  perform private.refuse_connector();
  if v_user is null then
    raise exception 'sem usuário' using errcode = '42501';
  end if;
  for v in
    select i.kind, i.id from jsonb_to_recordset(p_items) as i (kind text, id uuid)
     order by array_position(private.trash_tables(), i.kind)
  loop
    perform private.trash_drop(v_user, v.kind, v.id);
  end loop;
end;
$$;

-- Uma vez por dia: o que passou do prazo, e o que ficou esperando alguém parar de usar.
create function private.trash_sweep()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_table text;
  v record;
begin
  foreach v_table in array private.trash_tables() loop
    for v in execute format(
      'select id, user_id from public.%I
        where deleted_at is not null and (deleted_at = ''epoch'' or public.trash_expires(deleted_at) <= now())', v_table)
    loop
      perform private.trash_drop(v.user_id, v_table, v.id);
    end loop;
  end loop;
end;
$$;

select cron.schedule('trash-sweep', '23 6 * * *', $$select private.trash_sweep()$$);

comment on column public.project_files.deleted_at is
  'Excluído. O registro sai de vez depois de 30 dias, e o app apaga o conteúdo em seguida.';

-- Cópia de segurança ------------------------------------------------------------------

-- Quantos itens cada módulo tem e quantos mudaram desde a última cópia. Finanças e arquivos têm a sua
-- própria data, porque podem ficar de fora de uma cópia. Nulo: nunca foram copiados.
create function public.backup_status(
  p_since timestamptz default null,
  p_finance_since timestamptz default null,
  p_files_since timestamptz default null
)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v record;
  v_since timestamptz;
  v_total bigint;
  v_changed bigint;
  v_modules jsonb := '{}';
begin
  if (auth.jwt() ->> 'client_id') is not null then
    raise exception 'o conector não pode fazer isto' using errcode = '42501';
  end if;
  for v in
    select * from (values
      ('tasks', 'tasks'), ('tasks', 'saved_views'), ('calendar', 'events'),
      ('projects', 'projects'), ('projects', 'milestones'), ('projects', 'project_decisions'),
      ('notes', 'notes'), ('notes', 'note_folders'), ('ideas', 'ideas'), ('library', 'saved_links'),
      ('habits', 'habits'), ('habits', 'habit_logs'), ('habits', 'goals'),
      ('workouts', 'workouts'), ('workouts', 'workout_sessions'),
      ('food', 'food_dishes'), ('food', 'food_entries'), ('food', 'food_groceries'), ('food', 'food_items'),
      ('studies', 'study_courses'), ('studies', 'study_sessions'),
      ('finance', 'finance_accounts'), ('finance', 'finance_categories'), ('finance', 'finance_bills'),
      ('finance', 'finance_entries'), ('files', 'project_files')
    ) as s (module, name)
  loop
    v_since := case v.module when 'finance' then p_finance_since when 'files' then p_files_since else p_since end;
    execute format(
      'select count(*), count(*) filter (where $1 is null or updated_at > $1) from public.%I where deleted_at is null',
      v.name) into v_total, v_changed using v_since;
    v_modules := v_modules || jsonb_build_object(v.module, jsonb_build_object(
      'total', coalesce((v_modules -> v.module ->> 'total')::bigint, 0) + v_total,
      'changed', coalesce((v_modules -> v.module ->> 'changed')::bigint, 0) + v_changed));
  end loop;
  return jsonb_build_object(
    'now', now(),
    'files_bytes', (select coalesce(sum(size_bytes), 0) from public.project_files where deleted_at is null),
    'modules', v_modules);
end;
$$;

comment on function public.backup_status(timestamptz, timestamptz, timestamptz) is
  'Itens por módulo e quantos mudaram desde a última cópia de segurança.';

-- Quem pode chamar --------------------------------------------------------------------

revoke execute on function public.trash_since() from public, anon;
revoke execute on function public.trash_expires(timestamptz) from public, anon;
revoke execute on function public.trash_items(boolean) from public, anon;
revoke execute on function public.trash_delete(jsonb) from public, anon;
revoke execute on function public.backup_status(timestamptz, timestamptz, timestamptz) from public, anon;
grant execute on function public.trash_since() to authenticated;
grant execute on function public.trash_expires(timestamptz) to authenticated;
grant execute on function public.trash_items(boolean) to authenticated;
grant execute on function public.trash_delete(jsonb) to authenticated;
grant execute on function public.backup_status(timestamptz, timestamptz, timestamptz) to authenticated;
revoke execute on all functions in schema private from public, anon, authenticated;
