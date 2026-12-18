-- =====================================================================
-- Booze on Hand: initial schema
-- Apply with `supabase db push`, or paste into the Supabase SQL editor.
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. INGREDIENTS: what a thing IS, arranged in a tree.
--    Whiskey > Scotch > Single malt scotch. A recipe that asks for
--    "Whiskey" can be made with anything underneath it.
--    Mixers like ginger beer and lime are here too, with is_tracked = false:
--    recipes can list them and you can put them on the shopping list,
--    but they never appear in the inventory.
-- ---------------------------------------------------------------------
create table public.ingredients (
  id          bigint generated always as identity primary key,
  name        text not null unique,
  parent_id   bigint references public.ingredients (id),
  kind        text not null
              check (kind in ('spirit', 'liqueur', 'wine', 'bitters', 'syrup', 'mixer', 'other')),
  is_tracked  boolean not null default true
);


-- ---------------------------------------------------------------------
-- 2. PRODUCTS: a specific thing you buy (a brand + flavor).
--    Your 5-star rating and note live here, so they stay put
--    as bottles come and go.
-- ---------------------------------------------------------------------
create table public.products (
  id             bigint generated always as identity primary key,
  ingredient_id  bigint not null references public.ingredients (id),
  brand          text,
  flavor         text,
  rating         smallint check (rating between 1 and 5),
  rating_note    text,
  created_at     timestamptz not null default now(),
  -- "nulls not distinct" means two rows with the same brand and a blank
  -- flavor still count as duplicates.
  unique nulls not distinct (ingredient_id, brand, flavor)
);


-- ---------------------------------------------------------------------
-- 3. BOTTLES: each physical bottle you've ever bought.
--    Empty bottles stay (fill_level = 0), which gives you purchase
--    history: count the bottles for a product.
-- ---------------------------------------------------------------------
create table public.bottles (
  id            bigint generated always as identity primary key,
  product_id    bigint not null references public.products (id) on delete cascade,
  size_ml       integer check (size_ml > 0),
  fill_level    numeric(3, 2) not null default 1
                check (fill_level between 0 and 1),   -- 1 = full, 0 = empty
  is_sealed     boolean not null default true,
  location      text,
  notes         text,
  purchased_on  date,
  finished_on   date,
  updated_at    timestamptz not null default now(),
  updated_by    uuid default auth.uid() references auth.users (id)
);

create index bottles_product_id_idx on public.bottles (product_id);


-- Keep bookkeeping columns right automatically whenever a bottle changes.
create function public.touch_bottle()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  new.updated_by := auth.uid();

  -- An opened bottle is no longer sealed.
  if new.fill_level < 1 then
    new.is_sealed := false;
  end if;

  -- Stamp the day it ran out (and clear it if it gets "refilled" by mistake).
  if new.fill_level = 0 and old.fill_level > 0 then
    new.finished_on := coalesce(new.finished_on, current_date);
  elsif new.fill_level > 0 then
    new.finished_on := null;
  end if;

  return new;
end;
$$;

create trigger bottles_touch
before update on public.bottles
for each row execute function public.touch_bottle();


-- ---------------------------------------------------------------------
-- 4. RECIPES and what goes in them.
-- ---------------------------------------------------------------------
create table public.recipes (
  id            bigint generated always as identity primary key,
  name          text not null unique,
  is_mocktail   boolean not null default false,
  glass         text,
  garnish       text,            -- just text: garnishes aren't tracked
  instructions  text,
  source        text,            -- where the recipe came from, if anywhere
  created_by    uuid default auth.uid() references auth.users (id),
  created_at    timestamptz not null default now()
);

create table public.recipe_ingredients (
  id             bigint generated always as identity primary key,
  recipe_id      bigint not null references public.recipes (id) on delete cascade,
  ingredient_id  bigint not null references public.ingredients (id),
  amount         numeric,
  unit           text,           -- oz, dash, barspoon, to top...
  is_optional    boolean not null default false,
  sort_order     smallint not null default 0
);

create index recipe_ingredients_recipe_id_idx on public.recipe_ingredients (recipe_id);


-- ---------------------------------------------------------------------
-- 5. SHOPPING LIST (replaces the "Wish list" tab).
--    An item can be a general ingredient ("Dry vermouth"), a specific
--    product you liked ("Bacardi Superior"), or free text.
-- ---------------------------------------------------------------------
create table public.shopping_list (
  id             bigint generated always as identity primary key,
  ingredient_id  bigint references public.ingredients (id),
  product_id     bigint references public.products (id) on delete set null,
  item_text      text,
  note           text,
  is_done        boolean not null default false,
  added_by       uuid default auth.uid() references auth.users (id),
  created_at     timestamptz not null default now(),
  check (ingredient_id is not null or product_id is not null or item_text is not null)
);


-- ---------------------------------------------------------------------
-- 6. A handy view: one row per product with its history and rating.
--    security_invoker makes the view obey the same access rules as
--    the tables underneath it.
-- ---------------------------------------------------------------------
create view public.product_summary
with (security_invoker = true)
as
select
  p.id,
  p.brand,
  p.flavor,
  i.name                                         as ingredient,
  i.kind,
  p.rating,
  p.rating_note,
  count(b.id)                                    as bottles_bought,
  count(b.id) filter (where b.fill_level > 0)    as bottles_on_hand,
  max(b.purchased_on)                            as last_purchased
from public.products p
join public.ingredients i on i.id = p.ingredient_id
left join public.bottles b on b.product_id = p.id
group by p.id, i.name, i.kind;


-- ---------------------------------------------------------------------
-- 7. SECURITY (row level security).
--    Only signed-in users (you and Jen) can read or change anything.
--    Public sign-ups get switched off in the Supabase dashboard, so
--    nobody else can create an account.
-- ---------------------------------------------------------------------
alter table public.ingredients        enable row level security;
alter table public.products           enable row level security;
alter table public.bottles            enable row level security;
alter table public.recipes            enable row level security;
alter table public.recipe_ingredients enable row level security;
alter table public.shopping_list      enable row level security;

create policy "Signed-in users have full access" on public.ingredients
  for all to authenticated using (true) with check (true);
create policy "Signed-in users have full access" on public.products
  for all to authenticated using (true) with check (true);
create policy "Signed-in users have full access" on public.bottles
  for all to authenticated using (true) with check (true);
create policy "Signed-in users have full access" on public.recipes
  for all to authenticated using (true) with check (true);
create policy "Signed-in users have full access" on public.recipe_ingredients
  for all to authenticated using (true) with check (true);
create policy "Signed-in users have full access" on public.shopping_list
  for all to authenticated using (true) with check (true);
