-- Alimentação: RLS, formatos, refeições iniciais e o aviso do congelador.
begin;
create extension if not exists pgtap with schema extensions;

select plan(42);

insert into auth.users (id, instance_id, aud, role, email) values
  ('a0000000-0000-4000-8000-00000000000a', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'ana@exemplo.test'),
  ('b0000000-0000-4000-8000-00000000000b', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'bia@exemplo.test');

create function pg_temp.today() returns date language sql as
  $$ select (now() at time zone 'America/Sao_Paulo')::date $$;
create function pg_temp.fires() returns timestamp language sql as
  $$ select fire_at at time zone 'America/Sao_Paulo' from private.reminders
      where source_type = 'thaw' and source_id = 'aaaaaaaa-7777-4000-8000-000000000001' $$;
create function pg_temp.eve() returns timestamp language sql as
  $$ select pg_temp.today() + 2 + time '20:00' $$;

-- Refeições iniciais
select is(
  (select array_agg(name order by position) from public.food_meals where user_id = 'a0000000-0000-4000-8000-00000000000a'),
  array['Café', 'Almoço', 'Lanche', 'Jantar'], 'a conta nasce com quatro refeições'
);
select private.seed_food_meals('a0000000-0000-4000-8000-00000000000a');
select is(
  (select count(*)::int from public.food_meals where user_id = 'a0000000-0000-4000-8000-00000000000a'),
  4, 'criar de novo não repete'
);

update public.food_meals set id = 'aaaaaaaa-1111-4000-8000-000000000001'
 where user_id = 'a0000000-0000-4000-8000-00000000000a' and name = 'Almoço';
update public.food_meals set id = 'bbbbbbbb-1111-4000-8000-000000000001'
 where user_id = 'b0000000-0000-4000-8000-00000000000b' and name = 'Almoço';

set local role authenticated;
set local request.jwt.claims to '{"sub": "a0000000-0000-4000-8000-00000000000a", "role": "authenticated"}';

select is((select count(*)::int from public.food_meals), 4, 'cada pessoa vê só as suas refeições');
select lives_ok(
  $$ insert into public.food_meals (name, at_time, position) values ('Ceia', '22:30', 5) $$,
  'cria quantas refeições quiser'
);
select throws_ok($$ update public.food_meals set name = ' ' $$, '23514', null, 'refeição precisa de nome');
select throws_ok($$ update public.food_meals set at_time = '24:10' $$, '23514', null, 'hora inválida é recusada');
select throws_ok($$ update public.food_meals set icon = 'pizza' $$, '23514', null, 'ícone fora da lista é recusado');

-- Pratos e ingredientes
select lives_ok(
  $$ insert into public.food_dishes (id, name, items, servings) values
     ('aaaaaaaa-2222-4000-8000-000000000001', 'Arroz com ovo',
      '[{"name":"Arroz","food":"taco:3","qty":4,"unit":"colher de sopa","grams":100},
        {"name":"Molho da casa","food":null,"qty":null,"unit":null,"grams":null}]', 2) $$,
  'prato com ingrediente da tabela e um sem valor'
);
select throws_ok($$ update public.food_dishes set items = '{}' $$, '23514', null, 'ingredientes são uma lista');
select throws_ok($$ update public.food_dishes set items = null $$, '23502', null, 'e nunca nulos');
select throws_ok(
  $$ update public.food_dishes set items = '[{"name":"Arroz","food":"taco:3"}]' $$,
  '23514', null, 'faltar o peso é diferente de peso nulo'
);
select throws_ok(
  $$ update public.food_dishes set items = '[{"name":"Arroz","food":"outra:3","grams":10}]' $$,
  '23514', null, 'alimento precisa ser da tabela ou do rótulo'
);
select throws_ok(
  $$ update public.food_dishes set items = '[{"name":"Arroz","food":"taco:3","grams":-10}]' $$,
  '23514', null, 'peso negativo é recusado'
);
select throws_ok($$ update public.food_dishes set servings = 0 $$, '23514', null, 'rende ao menos uma porção');
select throws_ok($$ update public.food_dishes set prep_minutes = 0 $$, '23514', null, 'preparo de zero minuto é recusado');

-- Alimento do rótulo
select lives_ok(
  $$ insert into public.food_items (name, portion_g, kcal, protein, carbs, fat) values ('Granola', 40, 170, 4.2, 27, 5) $$,
  'copia um rótulo'
);
select throws_ok($$ update public.food_items set portion_g = 0 $$, '23514', null, 'porção zero é recusada');
select throws_ok($$ update public.food_items set kcal = -1 $$, '23514', null, 'caloria negativa é recusada');

-- Plano
select lives_ok(
  $$ insert into public.food_entries (id, day, meal_id, dish_id, name) values
     ('aaaaaaaa-7777-4000-8000-000000000001', pg_temp.today() + 3,
      'aaaaaaaa-1111-4000-8000-000000000001', 'aaaaaaaa-2222-4000-8000-000000000001', 'Arroz com ovo') $$,
  'planeja um prato'
);
select lives_ok(
  $$ insert into public.food_entries (day, meal_id, place, name, eaten_at) values
     (pg_temp.today(), 'aaaaaaaa-1111-4000-8000-000000000001', 'out', 'Restaurante', now()) $$,
  'comer fora sem conta fica com calorias nulas'
);
select throws_ok(
  $$ update public.food_entries set place = 'out' where dish_id is not null $$,
  '23514', null, 'prato seu não é comer fora'
);
select throws_ok($$ update public.food_entries set portions = 0 $$, '23514', null, 'come ao menos meia porção');
select lives_ok(
  $$ insert into public.food_entries (day, meal_id, place, name, kcal, eaten_at) values
     (pg_temp.today() - 1, 'aaaaaaaa-1111-4000-8000-000000000001', 'skipped', 'Não comi', 0, now()) $$,
  'pular a refeição conta zero, que é diferente de sem conta'
);
select throws_ok(
  $$ insert into public.food_entries (day, meal_id, name) values
     (pg_temp.today(), 'bbbbbbbb-1111-4000-8000-000000000001', 'Intruso') $$,
  '23503', null, 'não planeja na refeição de outra pessoa'
);

-- Compras
select lives_ok(
  $$ insert into public.food_groceries (week, key, name, got) values
     ('2026-12-21', 'taco:3', 'Arroz', true), (null, 'nome:sal', 'Sal', true) $$,
  'marca na semana e marca sempre tenho'
);
select throws_ok(
  $$ insert into public.food_groceries (key, name, manual) values ('nome:papel', 'Papel', true) $$,
  '23514', null, 'item acrescentado à mão é de uma semana'
);

-- Outra pessoa e sem sessão
set local request.jwt.claims to '{"sub": "b0000000-0000-4000-8000-00000000000b", "role": "authenticated"}';
select is(
  (select count(*)::int from public.food_items) + (select count(*)::int from public.food_dishes)
  + (select count(*)::int from public.food_entries) + (select count(*)::int from public.food_groceries),
  0, 'a outra pessoa não vê nada'
);
select throws_ok(
  $$ insert into public.food_entries (day, meal_id, dish_id, name) values
     (pg_temp.today(), 'bbbbbbbb-1111-4000-8000-000000000001', 'aaaaaaaa-2222-4000-8000-000000000001', 'Alheio') $$,
  '23503', null, 'nem planeja o prato dela'
);
set local role anon;
select throws_ok('select * from public.food_entries', '42501', null, 'sem sessão não há acesso');

-- Aviso do congelador: 20h da véspera, só com a opção ligada
reset role;
select is(pg_temp.fires(), null, 'prato que não é do congelador não avisa');

set local role authenticated;
set local request.jwt.claims to '{"sub": "a0000000-0000-4000-8000-00000000000a", "role": "authenticated"}';
update public.food_dishes set freezer = true;
reset role;
select is(pg_temp.fires(), pg_temp.eve(), 'ligar a opção arma o aviso do que já está no plano');

update public.food_entries set day = day + 1 where dish_id is not null;
select is(pg_temp.fires(), pg_temp.eve() + interval '1 day', 'mudar o dia leva o aviso junto');
update public.food_entries set thawed_at = now() where dish_id is not null;
select is(pg_temp.fires(), null, 'já tirou do congelador: não avisa');
update public.food_entries set thawed_at = null, day = day - 1 where dish_id is not null;
select is(pg_temp.fires(), pg_temp.eve(), 'desfazer arma de novo');
update public.food_entries set place = 'leftover' where dish_id is not null;
select is(pg_temp.fires(), null, 'sobra não sai do congelador');
update public.food_entries set place = 'home' where dish_id is not null;
update public.food_entries set eaten_at = now() where dish_id is not null;
select is(pg_temp.fires(), null, 'já comeu: não avisa');
update public.food_entries set eaten_at = null where dish_id is not null;

update public.profiles set timezone = 'America/Manaus' where id = 'a0000000-0000-4000-8000-00000000000a';
select is(pg_temp.fires(), pg_temp.eve() + interval '1 hour', 'mudar o fuso recalcula');
update public.profiles set timezone = 'America/Sao_Paulo' where id = 'a0000000-0000-4000-8000-00000000000a';

update private.reminders set fire_at = pg_temp.eve() at time zone 'America/Sao_Paulo' - interval '3 days', sent_at = null
 where source_type = 'thaw';
update public.food_entries set name = name where dish_id is not null;
select isnt(pg_temp.fires(), pg_temp.eve(), 'mudar o nome não mexe no aviso');

-- Envio: o nome do prato, a refeição e o dia dela (só os desta pessoa: o banco local pode ter outras)
delete from private.reminders where user_id <> 'a0000000-0000-4000-8000-00000000000a';
update private.reminders set fire_at = now() - interval '10 minutes', sent_at = null where source_type = 'thaw';
set local role service_role;
select is(
  (select jsonb_agg(jsonb_build_array(r ->> 'source_type', r ->> 'title', r ->> 'meal', r ->> 'day', r ->> 'timed'))
     from jsonb_array_elements(public.reminders_claim()) r),
  jsonb_build_array(jsonb_build_array('thaw', 'Arroz com ovo', 'Almoço', (pg_temp.today() + 3)::text, 'false')),
  'a reserva entrega o prato, a refeição e o dia'
);
reset role;

update public.food_dishes set freezer = false;
select is(pg_temp.fires(), null, 'desligar a opção cancela o aviso');
update public.food_dishes set freezer = true;
update public.food_entries set deleted_at = now() where dish_id is not null;
select is(pg_temp.fires(), null, 'tirar do plano cancela o aviso');
update public.food_entries set deleted_at = null where dish_id is not null;
update public.food_dishes set deleted_at = now();
select is(pg_temp.fires(), null, 'apagar o prato cancela o aviso');

select * from finish();
rollback;
