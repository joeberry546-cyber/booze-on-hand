-- =====================================================================
-- merge_ingredient(from_id, into_id): fold one category into another.
-- Used by the "Merge" button in the Categories editor. Running it as one
-- database function means it either all happens or none of it does.
--
--   * products move over (if the target already has the same brand and
--     flavor, the bottles join that product instead)
--   * recipe ingredients and shopping list items are repointed
--   * child categories move under the target
--   * the old category is deleted
-- =====================================================================

create function public.merge_ingredient(from_id bigint, into_id bigint)
returns void
language plpgsql
security invoker          -- runs with the signed-in user's own permissions
set search_path = ''
as $$
declare
  src record;
  twin_id bigint;
begin
  if from_id = into_id then
    raise exception 'Cannot merge a category into itself';
  end if;

  -- Products, one at a time so duplicates can be joined up.
  for src in select * from public.products where ingredient_id = from_id loop
    select id into twin_id
    from public.products
    where ingredient_id = into_id
      and brand is not distinct from src.brand
      and flavor is not distinct from src.flavor;

    if twin_id is null then
      update public.products set ingredient_id = into_id where id = src.id;
    else
      update public.bottles set product_id = twin_id where product_id = src.id;
      update public.shopping_list set product_id = twin_id where product_id = src.id;
      update public.products   -- keep a rating if only the old product had one
        set rating = coalesce(rating, src.rating),
            rating_note = coalesce(rating_note, src.rating_note)
        where id = twin_id;
      delete from public.products where id = src.id;
    end if;
  end loop;

  update public.recipe_ingredients set ingredient_id = into_id where ingredient_id = from_id;
  update public.shopping_list set ingredient_id = into_id where ingredient_id = from_id;
  update public.ingredients set parent_id = into_id where parent_id = from_id;
  delete from public.ingredients where id = from_id;
end;
$$;

revoke execute on function public.merge_ingredient(bigint, bigint) from public, anon;
grant execute on function public.merge_ingredient(bigint, bigint) to authenticated;
