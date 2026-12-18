-- =====================================================================
-- Let signed-in users actually use the tables.
-- New Supabase projects don't hand out table permissions automatically,
-- so the row level security rules alone weren't enough: the website got
-- "permission denied" and showed nothing. This grants access to the
-- "authenticated" role only (signed-in users), never "anon" (the public).
-- =====================================================================

grant select, insert, update, delete
  on public.ingredients,
     public.products,
     public.bottles,
     public.recipes,
     public.recipe_ingredients,
     public.shopping_list
  to authenticated;

grant select on public.product_summary to authenticated;

grant usage, select on all sequences in schema public to authenticated;
