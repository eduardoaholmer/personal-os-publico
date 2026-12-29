-- Etapa 8 · layout do dashboard por faixa de tela.
--
-- Uma linha por (dono, faixa): o celular, o tablet e o computador guardam ordem e visibilidade
-- dos widgets cada um no seu, para mexer no desktop não bagunçar o celular.
-- widgets: [{"id": "tarefas", "hidden": false}, …] na ordem em que aparecem.

create table public.widget_layouts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  breakpoint text not null check (breakpoint in ('mobile', 'tablet', 'desktop')),
  widgets jsonb not null default '[]'
    check (jsonb_typeof(widgets) = 'array' and jsonb_array_length(widgets) <= 40),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint widget_layouts_user_breakpoint_key unique (user_id, breakpoint)
);

create trigger widget_layouts_timestamps
  before insert or update on public.widget_layouts
  for each row execute function public.set_timestamps();

alter table public.widget_layouts enable row level security;
create policy "dono lê" on public.widget_layouts
  for select to authenticated using (user_id = (select auth.uid()));
create policy "dono cria" on public.widget_layouts
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "dono altera" on public.widget_layouts
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy "dono apaga" on public.widget_layouts
  for delete to authenticated using (user_id = (select auth.uid()));
revoke all on public.widget_layouts from anon, authenticated;
grant select, insert, update, delete on public.widget_layouts to authenticated;

-- Grava o layout de uma faixa (cria na primeira vez). Devolve a linha gravada.
create function public.save_widget_layout(p_breakpoint text, p_widgets jsonb)
returns public.widget_layouts
language sql
security invoker
set search_path = ''
as $$
  insert into public.widget_layouts (breakpoint, widgets)
  values (p_breakpoint, p_widgets)
  on conflict on constraint widget_layouts_user_breakpoint_key
  do update set widgets = excluded.widgets
  returning *;
$$;

revoke all on function public.save_widget_layout(text, jsonb) from public, anon;
grant execute on function public.save_widget_layout(text, jsonb) to authenticated;
