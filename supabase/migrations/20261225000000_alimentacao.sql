-- Alimentação: plano da semana, compras, calorias e macros.
--
-- food_meals:     as refeições do dia (café, almoço…): quantas a pessoa quiser, com nome e hora.
-- food_items:     alimentos copiados do rótulo. Os da tabela TACO vivem no app, não no banco.
-- food_dishes:    os pratos, com ingredientes e quantidades num campo só (a lista muda inteira).
-- food_entries:   o que está no plano de um dia e refeição. Marcar que comeu congela a conta:
--                 mudar o prato depois não reescreve o que já foi comido.
-- food_groceries: o que está em casa. Com semana: comprado ou já tinha naquela semana, ou item
--                 acrescentado à mão. Sem semana: preferência do ingrediente (sempre tenho, corredor).
--
-- Não tem espaço: comida é uma só para o dia todo, como as finanças pessoais.
-- Dois aparelhos sem internet podem gravar a mesma refeição ou o mesmo item: quem junta é o app.
-- Refeição sem quantidade fica com kcal nulo ("sem conta"), nunca zero.

create table public.food_meals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 40),
  at_time text not null check (at_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  icon text not null default 'prato' check (icon in ('cafe', 'prato', 'fruta', 'lua')),
  position double precision not null default 0,
  hidden boolean not null default false,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint food_meals_id_user_key unique (id, user_id)
);

create table public.food_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  portion_g numeric(7, 1) not null check (portion_g > 0),
  kcal numeric(7, 1) not null check (kcal >= 0),
  protein numeric(6, 1) not null check (protein >= 0),
  carbs numeric(6, 1) not null check (carbs >= 0),
  fat numeric(6, 1) not null check (fat >= 0),
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.food_items is 'Alimentos do rótulo: valores por porção, como na embalagem.';

-- Lista de ingredientes: [{ name, food, qty, unit, grams }]. Peso nulo: não entra na conta.
create function public.valid_ingredients(p_items jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select case when jsonb_typeof(p_items) = 'array' then
    jsonb_array_length(p_items) <= 60
    and not jsonb_path_exists(p_items, '$[*] ? (!(
      @.name.type() == "string" && @.name like_regex "^.{1,80}$"
      && (@.food.type() == "null"
          || (@.food.type() == "string" && @.food like_regex "^(taco:[0-9]{1,3}|own:[0-9a-f-]{36})$"))
      && (@.grams.type() == "null" || (@.grams.type() == "number" && @.grams > 0 && @.grams <= 20000))
    ))')
  else false end;
$$;

revoke execute on function public.valid_ingredients(jsonb) from public, anon;
grant execute on function public.valid_ingredients(jsonb) to authenticated, service_role;

create table public.food_dishes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  items jsonb not null default '[]' check (public.valid_ingredients(items)),
  servings int not null default 1 check (servings between 1 and 50),
  prep_minutes int check (prep_minutes between 1 and 1440),
  freezer boolean not null default false,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint food_dishes_id_user_key unique (id, user_id)
);

comment on column public.food_dishes.freezer is
  'Avisa na véspera, às 20h, para tirar do congelador.';

create table public.food_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  day date not null,
  meal_id uuid not null,
  place text not null default 'home' check (place in ('home', 'out', 'leftover', 'skipped')),
  dish_id uuid,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  items jsonb check (items is null or public.valid_ingredients(items)),
  portions numeric(4, 1) not null default 1 check (portions > 0 and portions <= 50),
  eaten_at timestamptz,
  kcal numeric(7, 1) check (kcal >= 0),
  protein numeric(6, 1) check (protein >= 0),
  carbs numeric(6, 1) check (carbs >= 0),
  fat numeric(6, 1) check (fat >= 0),
  partial boolean not null default false,
  thawed_at timestamptz,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint food_entries_meal_fk foreign key (meal_id, user_id) references public.food_meals (id, user_id),
  constraint food_entries_dish_fk foreign key (dish_id, user_id) references public.food_dishes (id, user_id),
  constraint food_entries_dish_place check (dish_id is null or place in ('home', 'leftover'))
);

comment on column public.food_entries.place is
  'home: em casa; out: fora; leftover: sobras (não pede compra); skipped: não comeu (conta zero).';
comment on column public.food_entries.kcal is
  'A conta guardada: congelada ao comer, ou informada em "comi fora". Nulo = sem conta.';
comment on column public.food_entries.partial is
  'Faltou contar algum ingrediente: a conta é um mínimo.';

create index food_entries_days on public.food_entries (user_id, day desc, id) where deleted_at is null;
create index food_entries_dish on public.food_entries (dish_id, day) where deleted_at is null;

create table public.food_groceries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  week date,
  key text not null check (char_length(key) between 1 and 80),
  name text not null check (char_length(btrim(name)) between 1 and 80),
  amount text check (char_length(amount) between 1 and 40),
  section text check (char_length(section) between 1 and 40),
  got boolean not null default false,
  manual boolean not null default false,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint food_groceries_manual check (not manual or week is not null)
);

comment on column public.food_groceries.week is
  'Primeiro dia da semana. Nulo: vale sempre (got = sempre tenho).';

create index food_groceries_week on public.food_groceries (user_id, week, id) where deleted_at is null;

create trigger food_meals_timestamps
  before insert or update on public.food_meals
  for each row execute function public.set_timestamps();
create trigger food_items_timestamps
  before insert or update on public.food_items
  for each row execute function public.set_timestamps();
create trigger food_dishes_timestamps
  before insert or update on public.food_dishes
  for each row execute function public.set_timestamps();
create trigger food_entries_timestamps
  before insert or update on public.food_entries
  for each row execute function public.set_timestamps();
create trigger food_groceries_timestamps
  before insert or update on public.food_groceries
  for each row execute function public.set_timestamps();

-- RLS --------------------------------------------------------------------------

alter table public.food_meals enable row level security;
alter table public.food_items enable row level security;
alter table public.food_dishes enable row level security;
alter table public.food_entries enable row level security;
alter table public.food_groceries enable row level security;

create policy "dono lê" on public.food_meals
  for select to authenticated using (user_id = (select auth.uid()));
create policy "dono cria" on public.food_meals
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "dono altera" on public.food_meals
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "dono apaga" on public.food_meals
  for delete to authenticated using (user_id = (select auth.uid()));

create policy "dono lê" on public.food_items
  for select to authenticated using (user_id = (select auth.uid()));
create policy "dono cria" on public.food_items
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "dono altera" on public.food_items
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "dono apaga" on public.food_items
  for delete to authenticated using (user_id = (select auth.uid()));

create policy "dono lê" on public.food_dishes
  for select to authenticated using (user_id = (select auth.uid()));
create policy "dono cria" on public.food_dishes
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "dono altera" on public.food_dishes
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "dono apaga" on public.food_dishes
  for delete to authenticated using (user_id = (select auth.uid()));

create policy "dono lê" on public.food_entries
  for select to authenticated using (user_id = (select auth.uid()));
create policy "dono cria" on public.food_entries
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "dono altera" on public.food_entries
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "dono apaga" on public.food_entries
  for delete to authenticated using (user_id = (select auth.uid()));

create policy "dono lê" on public.food_groceries
  for select to authenticated using (user_id = (select auth.uid()));
create policy "dono cria" on public.food_groceries
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "dono altera" on public.food_groceries
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "dono apaga" on public.food_groceries
  for delete to authenticated using (user_id = (select auth.uid()));

revoke all on public.food_meals, public.food_items, public.food_dishes, public.food_entries,
  public.food_groceries from anon, authenticated;
grant select, insert, update, delete on public.food_meals, public.food_items, public.food_dishes,
  public.food_entries, public.food_groceries to authenticated;

-- Quatro refeições para começar -------------------------------------------------------
-- Nascem com o perfil, no servidor, para dois aparelhos não criarem em dobro.

create function private.seed_food_meals(p_user uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.food_meals (user_id, name, at_time, icon, position)
  select p_user, m.name, m.at_time, m.icon, m.position
    from (values ('Café', '07:30', 'cafe', 1), ('Almoço', '12:30', 'prato', 2),
                 ('Lanche', '16:00', 'fruta', 3), ('Jantar', '20:00', 'lua', 4))
      as m (name, at_time, icon, position)
   where not exists (select 1 from public.food_meals where user_id = p_user);
$$;

create function private.food_meals_on_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.seed_food_meals(new.id);
  return null;
end;
$$;

create trigger profiles_food_meals
  after insert on public.profiles
  for each row execute function private.food_meals_on_profile();

select private.seed_food_meals(id) from public.profiles;

-- Aviso do congelador -------------------------------------------------------------------
-- Mesma fila dos outros lembretes (private.reminders, slot 1): às 20h da véspera, só para
-- prato marcado como congelado, que ainda não foi comido nem tirado do congelador.

alter table private.reminders drop constraint reminders_source_type_check;
alter table private.reminders add constraint reminders_source_type_check
  check (source_type in ('task', 'event', 'habit', 'bill', 'invoice', 'thaw'));

create function private.set_thaw_reminder(p_entry public.food_entries)
returns void
language sql
security definer
set search_path = ''
as $$
  select private.set_reminder(p_entry.user_id, 'thaw', p_entry.id, 1, (
    select f.fire_at
      from public.food_dishes d
     cross join lateral (
       select (p_entry.day - 1 + time '20:00') at time zone private.time_zone_of(p_entry.user_id) as fire_at
     ) as f
     where d.id = p_entry.dish_id and p_entry.place = 'home' and d.freezer and d.deleted_at is null
       and p_entry.deleted_at is null and p_entry.eaten_at is null and p_entry.thawed_at is null
       and f.fire_at > now() - interval '1 minute'
  ));
$$;

create function private.reminder_on_food_entry()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    delete from private.reminders where source_type = 'thaw' and source_id = old.id;
  else
    perform private.set_thaw_reminder(new);
  end if;
  return null;
end;
$$;

create trigger food_entries_reminder
  after insert or delete or update of day, dish_id, place, eaten_at, thawed_at, deleted_at
  on public.food_entries
  for each row execute function private.reminder_on_food_entry();

create function private.reminder_on_food_dish()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.set_thaw_reminder(e) from public.food_entries e
    where e.dish_id = new.id and e.day >= now()::date;
  return null;
end;
$$;

create trigger food_dishes_reminder
  after update of freezer, deleted_at on public.food_dishes
  for each row execute function private.reminder_on_food_dish();

create function private.thaw_on_timezone_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.timezone is distinct from old.timezone then
    perform private.set_thaw_reminder(e)
       from public.food_entries e
      where e.user_id = new.id and e.dish_id is not null and e.day >= now()::date;
  end if;
  return null;
end;
$$;

create trigger profiles_thaw_reminder
  after update of timezone on public.profiles
  for each row execute function private.thaw_on_timezone_change();

create or replace function public.reminders_claim(p_limit int default 100)
returns jsonb
language sql
security definer
set search_path = ''
as $$
  with due as (
    select source_type, source_id, slot from private.reminders
     where sent_at is null and fire_at <= now() and fire_at > now() - interval '1 hour'
     order by fire_at
     limit least(p_limit, 500)
     for update skip locked
  ), claimed as (
    update private.reminders r
       set sent_at = now(), attempts = r.attempts + 1
      from due
     where r.source_type = due.source_type and r.source_id = due.source_id and r.slot = due.slot
    returning r.*
  ), items as (
    select c.*, coalesce(t.title, e.title, h.name, b.name, a.name, d.name) as title,
           t.due_at, t.has_time, e.all_day, m.name as meal,
           c.fire_at + make_interval(
             mins => case c.slot when 1 then e.remind_before else e.remind_before_2 end) as event_start,
           coalesce(b.remind_days, a.remind_days, f.day - (c.fire_at at time zone private.time_zone_of(c.user_id))::date, 0)
             as days_before,
           private.time_zone_of(c.user_id) as zone
      from claimed c
      left join public.tasks t on c.source_type = 'task' and t.id = c.source_id
      left join public.events e on c.source_type = 'event' and e.id = c.source_id
      left join public.habits h on c.source_type = 'habit' and h.id = c.source_id
      left join public.finance_bills b on c.source_type = 'bill' and b.id = c.source_id
      left join public.finance_accounts a on c.source_type = 'invoice' and a.id = c.source_id
      left join public.food_entries f on c.source_type = 'thaw' and f.id = c.source_id
      left join public.food_dishes d on d.id = f.dish_id
      left join public.food_meals m on m.id = f.meal_id
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'source_type', i.source_type,
    'source_id', i.source_id,
    'slot', i.slot,
    'title', i.title,
    'meal', i.meal,
    'at', case i.source_type when 'task' then i.due_at when 'event' then i.event_start else i.fire_at end,
    -- Conta, fatura e prato congelado: o dia em que valem, sem hora.
    'day', case i.source_type
             when 'task' then (i.due_at at time zone 'UTC')::date
             when 'event' then (i.event_start at time zone i.zone)::date
             else (i.fire_at at time zone i.zone)::date + i.days_before end,
    'timed', case i.source_type
               when 'task' then i.has_time
               when 'event' then not i.all_day
               else i.source_type = 'habit' end,
    'time_zone', i.zone,
    'devices', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', s.id, 'endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth)), '[]'::jsonb)
      from public.push_subscriptions s where s.user_id = i.user_id)
  ) order by i.fire_at), '[]'::jsonb)
  from items i;
$$;

revoke execute on all functions in schema private from public, anon, authenticated;
