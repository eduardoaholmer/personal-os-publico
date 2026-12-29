-- Finanças pessoais.
--
-- Sem espaço e sem vínculo com projeto, tarefa ou qualquer dado do trabalho: só user_id e RLS.
-- Valores em centavos (bigint), sempre positivos: quem diz o sentido é o tipo do lançamento.
--
-- finance_accounts:   contas de banco e cartões. O cartão tem fechamento, vencimento e limite.
-- finance_categories: categorias do dia a dia e do cartão, com limite mensal opcional.
-- finance_bills:      o que se repete (ou vence uma vez): contas a pagar e entradas esperadas.
-- finance_entries:    os lançamentos. `month` é o mês em que contam: no cartão, o da fatura.
--
-- Tipos de lançamento:
--   out      gasto               in        entrada (num cartão, estorno)
--   payment  pagamento de fatura transfer  entre contas da própria pessoa
-- payment e transfer não são gasto: as compras do cartão já foram contadas.
--
-- Conta paga não é um campo: é existir um lançamento com bill_id naquele mês.

create table public.finance_accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('bank', 'card')),
  name text not null check (char_length(btrim(name)) between 1 and 60),
  closing_day int check (closing_day between 1 and 31),
  due_day int check (due_day between 1 and 31),
  limit_cents bigint check (limit_cents between 1 and 100000000000),
  remind_days int check (remind_days between 0 and 15),
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint finance_accounts_id_user_key unique (id, user_id),
  constraint finance_accounts_card check (
    case kind
      when 'card' then closing_day is not null and due_day is not null
      else closing_day is null and due_day is null and limit_cents is null and remind_days is null
    end
  )
);

comment on column public.finance_accounts.remind_days is
  'Cartão: avisa a fatura quantos dias antes de vencer (9h, fuso do perfil). Nulo = sem aviso.';

create table public.finance_categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 40),
  icon text not null default 'outros' check (icon ~ '^[a-z]{2,20}$'),
  limit_cents bigint check (limit_cents between 1 and 100000000000),
  position int not null default 0,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint finance_categories_id_user_key unique (id, user_id)
);

create table public.finance_bills (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null default 'out' check (kind in ('out', 'in')),
  name text not null check (char_length(btrim(name)) between 1 and 80),
  amount_cents bigint not null check (amount_cents between 1 and 100000000000),
  starts_on date not null,
  every_months int not null default 1 check (every_months in (0, 1, 2, 3, 6, 12)),
  ends_on date,
  remind_days int check (remind_days between 0 and 15),
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint finance_bills_id_user_key unique (id, user_id),
  constraint finance_bills_period check (ends_on is null or ends_on >= starts_on)
);

comment on column public.finance_bills.starts_on is
  'O primeiro vencimento. Os outros caem no mesmo dia do mês (ou no último, quando o mês é menor).';
comment on column public.finance_bills.every_months is 'De quantos em quantos meses. 0 = uma vez só.';
comment on column public.finance_bills.amount_cents is
  'O valor esperado. O que foi pago de verdade fica no lançamento.';

create table public.finance_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('out', 'in', 'payment', 'transfer')),
  amount_cents bigint not null check (amount_cents between 1 and 100000000000),
  description text not null check (char_length(btrim(description)) between 1 and 200),
  day date not null,
  month date not null check (extract(day from month) = 1),
  account_id uuid,
  category_id uuid,
  bill_id uuid,
  pays_card_id uuid,
  installment int,
  installments int,
  group_id uuid,
  import_id uuid,
  import_key text check (char_length(import_key) <= 300),
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint finance_entries_account_fk foreign key (account_id, user_id)
    references public.finance_accounts (id, user_id),
  constraint finance_entries_category_fk foreign key (category_id, user_id)
    references public.finance_categories (id, user_id),
  constraint finance_entries_bill_fk foreign key (bill_id, user_id)
    references public.finance_bills (id, user_id),
  constraint finance_entries_card_fk foreign key (pays_card_id, user_id)
    references public.finance_accounts (id, user_id),
  -- O mesmo lançamento do extrato nunca entra duas vezes na mesma conta.
  constraint finance_entries_import_key unique (account_id, import_key),
  constraint finance_entries_kind check (
    (kind in ('out', 'in') or (category_id is null and bill_id is null))
    and (kind = 'payment' or pays_card_id is null)
  ),
  constraint finance_entries_installments check (
    (installment is null and installments is null)
    or (installments between 2 and 99 and installment between 1 and installments)
  ),
  constraint finance_entries_import check (import_key is null or account_id is not null)
);

comment on column public.finance_entries.month is
  'O mês em que conta (dia 1). Na conta, o mês do dia; no cartão, o mês em que a fatura vence; '
  'num pagamento de conta, o mês do vencimento.';
comment on column public.finance_entries.import_key is
  'Dia, valor, descrição e repetição da linha do extrato: é o que reconhece um lançamento já importado.';

create index finance_accounts_active on public.finance_accounts (user_id) where deleted_at is null;
create index finance_categories_active on public.finance_categories (user_id) where deleted_at is null;
create index finance_bills_active on public.finance_bills (user_id) where deleted_at is null;
create index finance_entries_days on public.finance_entries (user_id, day desc, id) where deleted_at is null;
create index finance_entries_bill on public.finance_entries (bill_id, month) where bill_id is not null;
create index finance_entries_paid_card on public.finance_entries (pays_card_id, month) where pays_card_id is not null;
create index finance_entries_account on public.finance_entries (account_id, month) where account_id is not null;
create index finance_entries_import on public.finance_entries (import_id) where import_id is not null;

create trigger finance_accounts_timestamps
  before insert or update on public.finance_accounts
  for each row execute function public.set_timestamps();
create trigger finance_categories_timestamps
  before insert or update on public.finance_categories
  for each row execute function public.set_timestamps();
create trigger finance_bills_timestamps
  before insert or update on public.finance_bills
  for each row execute function public.set_timestamps();
create trigger finance_entries_timestamps
  before insert or update on public.finance_entries
  for each row execute function public.set_timestamps();

-- RLS --------------------------------------------------------------------------

alter table public.finance_accounts enable row level security;
alter table public.finance_categories enable row level security;
alter table public.finance_bills enable row level security;
alter table public.finance_entries enable row level security;

create policy "dono lê" on public.finance_accounts
  for select to authenticated using (user_id = (select auth.uid()));
create policy "dono cria" on public.finance_accounts
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "dono altera" on public.finance_accounts
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "dono apaga" on public.finance_accounts
  for delete to authenticated using (user_id = (select auth.uid()));

create policy "dono lê" on public.finance_categories
  for select to authenticated using (user_id = (select auth.uid()));
create policy "dono cria" on public.finance_categories
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "dono altera" on public.finance_categories
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "dono apaga" on public.finance_categories
  for delete to authenticated using (user_id = (select auth.uid()));

create policy "dono lê" on public.finance_bills
  for select to authenticated using (user_id = (select auth.uid()));
create policy "dono cria" on public.finance_bills
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "dono altera" on public.finance_bills
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "dono apaga" on public.finance_bills
  for delete to authenticated using (user_id = (select auth.uid()));

create policy "dono lê" on public.finance_entries
  for select to authenticated using (user_id = (select auth.uid()));
create policy "dono cria" on public.finance_entries
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "dono altera" on public.finance_entries
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "dono apaga" on public.finance_entries
  for delete to authenticated using (user_id = (select auth.uid()));

revoke all on public.finance_accounts, public.finance_categories, public.finance_bills, public.finance_entries
  from anon, authenticated;
grant select, insert, update, delete
  on public.finance_accounts, public.finance_categories, public.finance_bills, public.finance_entries
  to authenticated;

-- Primeiro acesso ------------------------------------------------------------------
-- As categorias prontas entram uma vez, quando a pessoa pede. O lock no perfil evita criar
-- em dobro com dois aparelhos ao mesmo tempo. Quem apagou tudo pode pedir de novo.

create function public.finance_start()
returns setof public.finance_categories
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'sem sessão' using errcode = '42501';
  end if;
  perform 1 from public.profiles where id = auth.uid() for update;
  if not exists (select 1 from public.finance_categories where deleted_at is null) then
    insert into public.finance_categories (name, icon, position)
    values
      ('Mercado', 'mercado', 1),
      ('Restaurantes', 'restaurantes', 2),
      ('Transporte', 'transporte', 3),
      ('Casa', 'casa', 4),
      ('Saúde', 'saude', 5),
      ('Compras', 'compras', 6),
      ('Lazer', 'lazer', 7),
      ('Outros', 'outros', 8);
  end if;
  return query
    select * from public.finance_categories where deleted_at is null order by position;
end;
$$;

-- Importação do extrato --------------------------------------------------------------
-- Tudo ou nada. Linha que já está na conta não muda; se tinha sido apagada (ou a importação
-- foi desfeita), volta. p_links liga a linha do extrato a um lançamento digitado antes.

create function public.finance_import(p_import uuid, p_entries jsonb, p_links jsonb default '[]')
returns int
language plpgsql
security invoker
set search_path = ''
as $$
declare
  added int;
begin
  if jsonb_array_length(p_entries) > 3000 or jsonb_array_length(p_links) > 3000 then
    raise exception 'extrato grande demais' using errcode = '22023';
  end if;

  insert into public.finance_entries as e (
    kind, amount_cents, description, day, month, account_id, category_id, bill_id, pays_card_id,
    installment, installments, group_id, import_id, import_key
  )
  select r.kind, r.amount_cents, r.description, r.day, r.month, r.account_id, r.category_id, r.bill_id,
         r.pays_card_id, r.installment, r.installments, r.group_id, p_import, r.import_key
    from jsonb_to_recordset(p_entries) as r (
      kind text, amount_cents bigint, description text, day date, month date, account_id uuid,
      category_id uuid, bill_id uuid, pays_card_id uuid, installment int, installments int,
      group_id uuid, import_key text
    )
  on conflict (account_id, import_key) do update
     set kind = excluded.kind, amount_cents = excluded.amount_cents, description = excluded.description,
         day = excluded.day, month = excluded.month, category_id = excluded.category_id,
         bill_id = excluded.bill_id, pays_card_id = excluded.pays_card_id,
         installment = excluded.installment, installments = excluded.installments,
         group_id = excluded.group_id, import_id = excluded.import_id, deleted_at = null
   where e.deleted_at is not null;
  get diagnostics added = row_count;

  update public.finance_entries e
     set account_id = l.account_id, import_key = l.import_key
    from jsonb_to_recordset(p_links) as l (id uuid, account_id uuid, import_key text)
   where e.id = l.id and e.import_key is null and e.deleted_at is null
     and not exists (
       select 1 from public.finance_entries o
        where o.account_id = l.account_id and o.import_key = l.import_key
     );
  return added;
end;
$$;

comment on function public.finance_import(uuid, jsonb, jsonb) is
  'Importa as linhas confirmadas de um extrato de uma vez. Repetir a chamada não duplica.';

revoke execute on function public.finance_start(), public.finance_import(uuid, jsonb, jsonb) from public, anon;
grant execute on function public.finance_start(), public.finance_import(uuid, jsonb, jsonb) to authenticated;

-- Avisos de vencimento ---------------------------------------------------------------
-- Mesma fila dos outros lembretes (private.reminders, slot 1): às 9h, tantos dias antes, só
-- enquanto a conta do mês não foi paga. A fatura avisa se tem compras e não foi paga.

alter table private.reminders drop constraint reminders_source_type_check;
alter table private.reminders add constraint reminders_source_type_check
  check (source_type in ('task', 'event', 'habit', 'bill', 'invoice'));

create function private.at_nine(p_user uuid, p_day date)
returns timestamptz
language sql
stable
security definer
set search_path = ''
as $$
  select (p_day + time '09:00') at time zone private.time_zone_of(p_user);
$$;

create function private.bill_fire_at(p_bill public.finance_bills)
returns timestamptz
language sql
stable
security definer
set search_path = ''
as $$
  with past as (
    select greatest(0, (extract(year from age(now()::date, p_bill.starts_on)) * 12
           + extract(month from age(now()::date, p_bill.starts_on)))::int / nullif(p_bill.every_months, 0) - 1) as n
  ), due as (
    -- Sempre a partir do primeiro vencimento: dia 31 vira 28 em fevereiro e volta a 31 em março.
    select (p_bill.starts_on + make_interval(months => step * p_bill.every_months))::date as day
      from past, generate_series(coalesce(past.n, 0),
                                 case when p_bill.every_months = 0 then 0 else past.n + 14 end) as step
  )
  select private.at_nine(p_bill.user_id, due.day - p_bill.remind_days)
    from due
   where p_bill.remind_days is not null and p_bill.kind = 'out' and p_bill.deleted_at is null
     and (p_bill.ends_on is null or due.day <= p_bill.ends_on)
     and private.at_nine(p_bill.user_id, due.day - p_bill.remind_days) > now() - interval '1 minute'
     and not exists (
       select 1 from public.finance_entries e
        where e.bill_id = p_bill.id and e.deleted_at is null
          and e.month = date_trunc('month', due.day)::date
     )
   order by due.day
   limit 1;
$$;

create function private.invoice_fire_at(p_card public.finance_accounts)
returns timestamptz
language sql
stable
security definer
set search_path = ''
as $$
  select private.at_nine(p_card.user_id, due.day - p_card.remind_days)
    from generate_series(0, 3) as n
   cross join lateral (
     select (date_trunc('month', now()) + make_interval(months => n))::date as month
   ) as m
   cross join lateral (
     select least(m.month + p_card.due_day - 1,
                  (m.month + interval '1 month' - interval '1 day')::date) as day
   ) as due
   where p_card.remind_days is not null and p_card.kind = 'card' and p_card.deleted_at is null
     and private.at_nine(p_card.user_id, due.day - p_card.remind_days) > now() - interval '1 minute'
     and coalesce((
       select sum(case e.kind when 'out' then e.amount_cents when 'in' then -e.amount_cents end)
         from public.finance_entries e
        where e.account_id = p_card.id and e.month = m.month and e.deleted_at is null
     ), 0) > 0
     and not exists (
       select 1 from public.finance_entries e
        where e.pays_card_id = p_card.id and e.month = m.month and e.deleted_at is null
     )
   order by m.month
   limit 1;
$$;

create function private.set_bill_reminder(p_bill public.finance_bills)
returns void
language sql
security definer
set search_path = ''
as $$
  select private.set_reminder(p_bill.user_id, 'bill', p_bill.id, 1, private.bill_fire_at(p_bill));
$$;

create function private.set_invoice_reminder(p_card public.finance_accounts)
returns void
language sql
security definer
set search_path = ''
as $$
  select private.set_reminder(p_card.user_id, 'invoice', p_card.id, 1, private.invoice_fire_at(p_card));
$$;

create function private.reminder_on_bill_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    delete from private.reminders where source_type = 'bill' and source_id = old.id;
  else
    perform private.set_bill_reminder(new);
  end if;
  return null;
end;
$$;

create trigger finance_bills_reminder
  after insert or delete
     or update of kind, starts_on, every_months, ends_on, remind_days, deleted_at
  on public.finance_bills
  for each row execute function private.reminder_on_bill_change();

create function private.reminder_on_card_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    delete from private.reminders where source_type = 'invoice' and source_id = old.id;
  else
    perform private.set_invoice_reminder(new);
  end if;
  return null;
end;
$$;

create trigger finance_accounts_reminder
  after insert or delete or update of due_day, remind_days, deleted_at
  on public.finance_accounts
  for each row execute function private.reminder_on_card_change();

create function private.reminder_on_finance_entry()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.set_bill_reminder(b) from public.finance_bills b
    where b.id in (new.bill_id, old.bill_id) and b.remind_days is not null;
  perform private.set_invoice_reminder(a) from public.finance_accounts a
    where a.id in (new.account_id, old.account_id, new.pays_card_id, old.pays_card_id)
      and a.remind_days is not null;
  return null;
end;
$$;

create trigger finance_entries_reminder
  after insert or delete
     or update of kind, amount_cents, month, account_id, bill_id, pays_card_id, deleted_at
  on public.finance_entries
  for each row execute function private.reminder_on_finance_entry();

create or replace function private.reminder_on_timezone_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.timezone is distinct from old.timezone then
    perform private.set_task_reminders(t)
       from public.tasks t
      where t.user_id = new.id and not t.has_time
        and (t.remind_before is not null or t.remind_before_2 is not null);
    perform private.set_event_reminders(e)
       from public.events e
      where e.user_id = new.id and (e.all_day or e.recurrence is not null)
        and (e.remind_before is not null or e.remind_before_2 is not null);
    perform private.set_bill_reminder(b)
       from public.finance_bills b
      where b.user_id = new.id and b.remind_days is not null;
    perform private.set_invoice_reminder(a)
       from public.finance_accounts a
      where a.user_id = new.id and a.remind_days is not null;
  end if;
  if new.timezone is distinct from old.timezone or new.week_start is distinct from old.week_start then
    perform private.set_habit_reminder(h)
       from public.habits h
      where h.user_id = new.id and h.remind_at is not null;
  end if;
  return null;
end;
$$;

-- Depois de avisar (ou de perder a hora), arma a próxima vez.
create or replace function private.reminders_rearm()
returns void
language sql
security definer
set search_path = ''
as $$
  select private.set_reminder(e.user_id, 'event', e.id, r.slot, private.event_fire_at(
           e, case r.slot when 1 then e.remind_before else e.remind_before_2 end))
    from private.reminders r
    join public.events e on e.id = r.source_id
   where r.source_type = 'event' and e.recurrence is not null
     and (r.sent_at < now() - interval '5 minutes' or r.fire_at < now() - interval '1 hour');
  select private.set_habit_reminder(h)
    from private.reminders r
    join public.habits h on h.id = r.source_id
   where r.source_type = 'habit'
     and (r.sent_at < now() - interval '5 minutes' or r.fire_at < now() - interval '1 hour');
  select private.set_bill_reminder(b)
    from private.reminders r
    join public.finance_bills b on b.id = r.source_id
   where r.source_type = 'bill'
     and (r.sent_at < now() - interval '5 minutes' or r.fire_at < now() - interval '1 hour');
  select private.set_invoice_reminder(a)
    from private.reminders r
    join public.finance_accounts a on a.id = r.source_id
   where r.source_type = 'invoice'
     and (r.sent_at < now() - interval '5 minutes' or r.fire_at < now() - interval '1 hour');
$$;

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
    select c.*, coalesce(t.title, e.title, h.name, b.name, a.name) as title, t.due_at, t.has_time, e.all_day,
           c.fire_at + make_interval(
             mins => case c.slot when 1 then e.remind_before else e.remind_before_2 end) as event_start,
           coalesce(b.remind_days, a.remind_days, 0) as days_before,
           private.time_zone_of(c.user_id) as zone
      from claimed c
      left join public.tasks t on c.source_type = 'task' and t.id = c.source_id
      left join public.events e on c.source_type = 'event' and e.id = c.source_id
      left join public.habits h on c.source_type = 'habit' and h.id = c.source_id
      left join public.finance_bills b on c.source_type = 'bill' and b.id = c.source_id
      left join public.finance_accounts a on c.source_type = 'invoice' and a.id = c.source_id
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'source_type', i.source_type,
    'source_id', i.source_id,
    'slot', i.slot,
    'title', i.title,
    'at', case i.source_type when 'task' then i.due_at when 'event' then i.event_start else i.fire_at end,
    -- Conta e fatura: o dia em que vencem, sem hora e sem valor.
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
