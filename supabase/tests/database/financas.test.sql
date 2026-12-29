-- Finanças: RLS, regras dos lançamentos, importação sem repetir e avisos de vencimento.
begin;
create extension if not exists pgtap with schema extensions;

select plan(42);

insert into auth.users (id, instance_id, aud, role, email) values
  ('a0000000-0000-4000-8000-00000000000a', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'ana@exemplo.test'),
  ('b0000000-0000-4000-8000-00000000000b', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'bia@exemplo.test');
insert into public.finance_accounts (id, user_id, kind, name) values
  ('bbbbbbbb-1111-4000-8000-000000000001', 'b0000000-0000-4000-8000-00000000000b', 'bank', 'Conta da Bia');

create function pg_temp.today() returns date language sql as
  $$ select (now() at time zone 'America/Sao_Paulo')::date $$;
create function pg_temp.month(p_plus int) returns date language sql as
  $$ select (date_trunc('month', pg_temp.today()) + make_interval(months => p_plus))::date $$;
-- Quantos dias faltam para o aviso (nulo = sem aviso armado).
create function pg_temp.fires_in(p_id uuid) returns int language sql as
  $$ select (fire_at at time zone 'America/Sao_Paulo')::date - pg_temp.today()
       from private.reminders where source_id = p_id $$;

set local role authenticated;
set local request.jwt.claims to '{"sub": "a0000000-0000-4000-8000-00000000000a", "role": "authenticated"}';

-- Primeiro acesso
select is((select count(*)::int from public.finance_start()), 8, 'começar cria as categorias prontas');
select is((select count(*)::int from public.finance_start()), 8, 'começar de novo não repete');

-- Contas e cartões
select lives_ok(
  $$ insert into public.finance_accounts (id, kind, name, closing_day, due_day, limit_cents) values
     ('aaaaaaaa-1111-4000-8000-000000000001', 'bank', 'Conta', null, null, null),
     ('aaaaaaaa-1111-4000-8000-000000000002', 'card', 'Cartão', 19, 26, 500000) $$,
  'cria conta e cartão'
);
select throws_ok(
  $$ insert into public.finance_accounts (kind, name) values ('card', 'Sem datas') $$,
  '23514', null, 'cartão precisa de fechamento e vencimento'
);
select throws_ok(
  $$ insert into public.finance_accounts (kind, name, limit_cents) values ('bank', 'Conta', 100) $$,
  '23514', null, 'conta de banco não tem limite'
);
select throws_ok(
  $$ update public.finance_accounts set due_day = 32 where kind = 'card' $$, '23514', null, 'vencimento vai até o dia 31'
);

-- Contas a pagar
select lives_ok(
  $$ insert into public.finance_bills (id, name, amount_cents, starts_on) values
     ('aaaaaaaa-2222-4000-8000-000000000001', 'Internet', 11990, pg_temp.month(0)) $$,
  'cria conta que repete'
);
select throws_ok(
  $$ insert into public.finance_bills (name, amount_cents, starts_on) values ('Zero', 0, '2026-12-01') $$,
  '23514', null, 'conta de zero é recusada'
);
select throws_ok(
  $$ insert into public.finance_bills (name, amount_cents, starts_on, every_months) values ('Semanal', 100, '2026-12-01', 5) $$,
  '23514', null, 'só intervalos conhecidos'
);

-- Lançamentos
select lives_ok(
  $$ insert into public.finance_entries (id, kind, amount_cents, description, day, month) values
     ('aaaaaaaa-3333-4000-8000-000000000001', 'out', 8240, 'Mercado', '2026-12-22', '2026-12-01') $$,
  'lança um gasto sem conta e sem categoria'
);
select throws_ok(
  $$ insert into public.finance_entries (kind, amount_cents, description, day, month) values
     ('out', -100, 'Negativo', '2026-12-22', '2026-12-01') $$,
  '23514', null, 'valor é sempre positivo'
);
select throws_ok(
  $$ insert into public.finance_entries (kind, amount_cents, description, day, month) values
     ('out', 100, 'Mês torto', '2026-12-22', '2026-12-22') $$,
  '23514', null, 'o mês começa no dia 1'
);
select throws_ok(
  $$ insert into public.finance_entries (kind, amount_cents, description, day, month, category_id)
     select 'payment', 100, 'Fatura', '2026-12-22', '2026-12-01', id from public.finance_categories limit 1 $$,
  '23514', null, 'pagamento de fatura não tem categoria'
);
select throws_ok(
  $$ insert into public.finance_entries (kind, amount_cents, description, day, month, pays_card_id) values
     ('out', 100, 'Gasto', '2026-12-22', '2026-12-01', 'aaaaaaaa-1111-4000-8000-000000000002') $$,
  '23514', null, 'só pagamento aponta para a fatura'
);
select throws_ok(
  $$ insert into public.finance_entries (kind, amount_cents, description, day, month, installment, installments) values
     ('out', 100, 'Parcela', '2026-12-22', '2026-12-01', 4, 3) $$,
  '23514', null, 'parcela 4 de 3 não existe'
);
select throws_ok(
  $$ insert into public.finance_entries (kind, amount_cents, description, day, month, account_id) values
     ('out', 100, 'Intruso', '2026-12-22', '2026-12-01', 'bbbbbbbb-1111-4000-8000-000000000001') $$,
  '23503', null, 'não lança na conta de outra pessoa'
);

-- Importação
create function pg_temp.extrato(p_amount int default 14620) returns jsonb language sql as $$
  select jsonb_build_array(
    jsonb_build_object('kind', 'out', 'amount_cents', p_amount, 'description', 'SUPERMERCADO', 'day', '2026-12-21',
      'month', '2026-12-01', 'account_id', 'aaaaaaaa-1111-4000-8000-000000000001', 'import_key', 'k1'),
    jsonb_build_object('kind', 'in', 'amount_cents', 120000, 'description', 'PIX RECEBIDO', 'day', '2026-12-15',
      'month', '2026-12-01', 'account_id', 'aaaaaaaa-1111-4000-8000-000000000001', 'import_key', 'k2'))
$$;
select is(
  public.finance_import('aaaaaaaa-4444-4000-8000-000000000001', pg_temp.extrato(),
    '[{"id": "aaaaaaaa-3333-4000-8000-000000000001", "account_id": "aaaaaaaa-1111-4000-8000-000000000001", "import_key": "k3"}]'),
  2, 'importa as linhas novas'
);
select is(
  (select import_key from public.finance_entries where id = 'aaaaaaaa-3333-4000-8000-000000000001'),
  'k3', 'liga a linha ao lançamento digitado'
);
select is(
  public.finance_import('aaaaaaaa-4444-4000-8000-000000000002', pg_temp.extrato(99900)),
  0, 'o mesmo extrato não entra duas vezes'
);
select is(
  (select amount_cents::int from public.finance_entries where import_key = 'k1'), 14620,
  'e não muda o que já estava aqui'
);
update public.finance_entries set deleted_at = now() where import_id = 'aaaaaaaa-4444-4000-8000-000000000001';
select is(
  public.finance_import('aaaaaaaa-4444-4000-8000-000000000003', pg_temp.extrato()),
  2, 'depois de desfazer, dá para importar de novo'
);
select is(
  (select count(*)::int from public.finance_entries where deleted_at is null), 3, 'sem sobrar repetido'
);
select throws_ok(
  $$ select public.finance_import(gen_random_uuid(), '[
     {"kind": "out", "amount_cents": 100, "description": "Boa", "day": "2026-12-20", "month": "2026-12-01",
      "account_id": "aaaaaaaa-1111-4000-8000-000000000001", "import_key": "k8"},
     {"kind": "out", "amount_cents": 0, "description": "Ruim", "day": "2026-12-20", "month": "2026-12-01",
      "account_id": "aaaaaaaa-1111-4000-8000-000000000001", "import_key": "k9"}]') $$,
  '23514', null, 'linha inválida recusa o extrato inteiro'
);
select is(
  (select count(*)::int from public.finance_entries where import_key in ('k8', 'k9')), 0, 'nada entra pela metade'
);

-- Avisos
reset role;
select is(pg_temp.fires_in('aaaaaaaa-2222-4000-8000-000000000001'), null, 'conta sem aviso não arma nada');
set local role authenticated;
insert into public.finance_bills (id, name, amount_cents, starts_on, remind_days) values
  ('aaaaaaaa-2222-4000-8000-000000000002', 'Energia', 14830, pg_temp.today() + 3, 1),
  ('aaaaaaaa-2222-4000-8000-000000000003', 'Uma vez', 5000, pg_temp.today() + 5, 0);
update public.finance_bills set every_months = 0 where id = 'aaaaaaaa-2222-4000-8000-000000000003';
insert into public.finance_bills (id, kind, name, amount_cents, starts_on, remind_days) values
  ('aaaaaaaa-2222-4000-8000-000000000004', 'in', 'Salário', 500000, pg_temp.today() + 3, 1);
reset role;
select is(pg_temp.fires_in('aaaaaaaa-2222-4000-8000-000000000002'), 2, 'avisa na véspera do vencimento');
select is(pg_temp.fires_in('aaaaaaaa-2222-4000-8000-000000000003'), 5, 'conta de uma vez avisa no dia');
select is(pg_temp.fires_in('aaaaaaaa-2222-4000-8000-000000000004'), null, 'entrada esperada não avisa');
select is(
  (select to_char(fire_at at time zone 'America/Sao_Paulo', 'HH24:MI') from private.reminders
    where source_id = 'aaaaaaaa-2222-4000-8000-000000000002'), '09:00', 'às 9h do fuso do perfil'
);

set local role authenticated;
insert into public.finance_entries (id, kind, amount_cents, description, day, month, bill_id) values
  ('aaaaaaaa-3333-4000-8000-000000000010', 'out', 15100, 'Energia', pg_temp.today(),
   date_trunc('month', pg_temp.today() + 3)::date, 'aaaaaaaa-2222-4000-8000-000000000002'),
  ('aaaaaaaa-3333-4000-8000-000000000011', 'out', 5000, 'Uma vez', pg_temp.today(),
   date_trunc('month', pg_temp.today() + 5)::date, 'aaaaaaaa-2222-4000-8000-000000000003');
reset role;
select is(
  pg_temp.fires_in('aaaaaaaa-2222-4000-8000-000000000002'),
  (pg_temp.today() + 3 + interval '1 month')::date - 1 - pg_temp.today(),
  'conta paga só avisa no mês que vem'
);
select is(pg_temp.fires_in('aaaaaaaa-2222-4000-8000-000000000003'), null, 'conta de uma vez, paga, não avisa mais');
set local role authenticated;
update public.finance_entries set deleted_at = now() where id = 'aaaaaaaa-3333-4000-8000-000000000010';
reset role;
select is(pg_temp.fires_in('aaaaaaaa-2222-4000-8000-000000000002'), 2, 'desmarcar arma o aviso de volta');

set local role authenticated;
update public.finance_bills set ends_on = pg_temp.today() + 3, starts_on = pg_temp.today() - 40
 where id = 'aaaaaaaa-2222-4000-8000-000000000002';
update public.finance_bills set ends_on = pg_temp.today() - 1 where id = 'aaaaaaaa-2222-4000-8000-000000000002';
reset role;
select is(pg_temp.fires_in('aaaaaaaa-2222-4000-8000-000000000002'), null, 'conta que acabou não avisa');
set local role authenticated;
update public.finance_bills set ends_on = null, starts_on = pg_temp.today() + 3
 where id = 'aaaaaaaa-2222-4000-8000-000000000002';
reset role;

-- Fatura: só avisa com compras e sem pagamento.
set local role authenticated;
update public.finance_accounts set remind_days = 0, due_day = 31 where id = 'aaaaaaaa-1111-4000-8000-000000000002';
reset role;
select is(pg_temp.fires_in('aaaaaaaa-1111-4000-8000-000000000002'), null, 'fatura vazia não avisa');
set local role authenticated;
insert into public.finance_entries (kind, amount_cents, description, day, month, account_id) values
  ('out', 74200, 'Compra', pg_temp.today(), pg_temp.month(1), 'aaaaaaaa-1111-4000-8000-000000000002');
reset role;
select is(
  pg_temp.fires_in('aaaaaaaa-1111-4000-8000-000000000002'), pg_temp.month(2) - 1 - pg_temp.today(),
  'fatura com compra avisa no vencimento'
);
set local role authenticated;
insert into public.finance_entries (kind, amount_cents, description, day, month, pays_card_id) values
  ('payment', 74200, 'Fatura', pg_temp.today(), pg_temp.month(1), 'aaaaaaaa-1111-4000-8000-000000000002');
reset role;
select is(pg_temp.fires_in('aaaaaaaa-1111-4000-8000-000000000002'), null, 'fatura paga não avisa');

-- O aviso leva o nome e o dia, nunca o valor.
update private.reminders set fire_at = now(), sent_at = null
 where source_id = 'aaaaaaaa-2222-4000-8000-000000000002';
create temp table claimed as
  select item from jsonb_array_elements(public.reminders_claim(500)) as item
   where item ->> 'source_id' = 'aaaaaaaa-2222-4000-8000-000000000002';
select is(
  (select item ->> 'day' from claimed), (pg_temp.today() + 1)::text, 'o aviso leva o dia do vencimento'
);
select ok(
  (select item ->> 'title' = 'Energia' and item::text !~ '14830' from claimed), 'e não leva o valor'
);

-- Outra pessoa e visitante
set local role authenticated;
set local request.jwt.claims to '{"sub": "b0000000-0000-4000-8000-00000000000b", "role": "authenticated"}';
select is(
  (select count(*)::int from public.finance_entries) + (select count(*)::int from public.finance_bills)
  + (select count(*)::int from public.finance_categories), 0, 'outra pessoa não lê nada'
);
update public.finance_entries set description = 'mudou';
select throws_ok(
  $$ insert into public.finance_entries (user_id, kind, amount_cents, description, day, month) values
     ('a0000000-0000-4000-8000-00000000000a', 'out', 100, 'Intruso', '2026-12-22', '2026-12-01') $$,
  '42501', null, 'não cria em nome de outra pessoa'
);
set local role anon;
select throws_ok($$ select * from public.finance_entries $$, '42501', null, 'visitante não tem acesso');
reset role;
select is(
  (select count(*)::int from public.finance_entries where description = 'mudou'), 0, 'outra pessoa não altera'
);

select * from finish();
rollback;
