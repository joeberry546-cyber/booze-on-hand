-- =====================================================================
-- Booze on Hand: tidy up the categories (Alyssa's review, Dec 20).
--   1. A "Liqueur" parent for every liqueur
--   2. Triple sec merged into Orange liqueur (Blue curaçao stays)
--   3. New generic Fruit, Cream and Nut liqueurs, and a Schnapps group
--   4. "Peach Schnopps" renamed and moved under Schnapps
--   5. A "Wine" parent for red, white, rosé, sparkling and mulled
-- =====================================================================

-- 1. The Liqueur parent, and every top-level liqueur moves under it.
insert into public.ingredients (name, kind) values ('Liqueur', 'liqueur');

update public.ingredients
set parent_id = (select id from public.ingredients where name = 'Liqueur')
where kind = 'liqueur' and parent_id is null and name <> 'Liqueur';


-- 2. Merge Triple sec into Orange liqueur: point everything that used
--    Triple sec at Orange liqueur, then delete it.
update public.products
set ingredient_id = (select id from public.ingredients where name = 'Orange liqueur')
where ingredient_id = (select id from public.ingredients where name = 'Triple sec');

update public.recipe_ingredients
set ingredient_id = (select id from public.ingredients where name = 'Orange liqueur')
where ingredient_id = (select id from public.ingredients where name = 'Triple sec');

update public.shopping_list
set ingredient_id = (select id from public.ingredients where name = 'Orange liqueur')
where ingredient_id = (select id from public.ingredients where name = 'Triple sec');

delete from public.ingredients where name = 'Triple sec';


-- 3. New generic liqueurs and the Schnapps group, all under Liqueur.
insert into public.ingredients (name, parent_id, kind)
select v.name, l.id, 'liqueur'
from (values ('Fruit liqueur'), ('Cream liqueur'), ('Nut liqueur'), ('Schnapps')) as v (name)
cross join (select id from public.ingredients where name = 'Liqueur') as l;

update public.ingredients
set parent_id = (select id from public.ingredients where name = 'Schnapps')
where name = 'Butterscotch schnapps';


-- 4. Fix the peach schnapps: spelling, kind, and place in the tree.
update public.ingredients
set name = 'Peach schnapps',
    kind = 'liqueur',
    parent_id = (select id from public.ingredients where name = 'Schnapps')
where name = 'Peach Schnopps';


-- 5. The Wine parent. Fortified wine and Mead stay on their own.
insert into public.ingredients (name, kind) values ('Wine', 'wine');

update public.ingredients
set parent_id = (select id from public.ingredients where name = 'Wine')
where name in ('Red wine', 'White wine', 'Rosé wine', 'Sparkling wine', 'Mulled wine');
