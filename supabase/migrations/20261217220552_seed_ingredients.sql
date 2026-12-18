-- =====================================================================
-- Booze on Hand: the starting ingredient tree.
-- Add to it any time; these are just enough to cover your current
-- bottles, your wish list, and the starter recipes.
-- =====================================================================

-- Level 1: the broad categories (no parent).
insert into public.ingredients (name, kind, is_tracked) values
  -- spirits
  ('Gin', 'spirit', true),
  ('Vodka', 'spirit', true),
  ('Rum', 'spirit', true),
  ('Tequila', 'spirit', true),
  ('Mezcal', 'spirit', true),
  ('Whiskey', 'spirit', true),
  ('Brandy', 'spirit', true),
  ('Absinthe', 'spirit', true),
  ('Baijiu', 'spirit', true),
  -- liqueurs
  ('Orange liqueur', 'liqueur', true),
  ('Coffee liqueur', 'liqueur', true),
  ('Melon liqueur', 'liqueur', true),
  ('Butterscotch schnapps', 'liqueur', true),
  ('Herbal liqueur', 'liqueur', true),
  ('Bitter aperitivo', 'liqueur', true),
  -- wine
  ('Red wine', 'wine', true),
  ('White wine', 'wine', true),
  ('Rosé wine', 'wine', true),
  ('Sparkling wine', 'wine', true),
  ('Fortified wine', 'wine', true),
  ('Mulled wine', 'wine', true),
  ('Mead', 'wine', true),
  -- bitters and syrups
  ('Bitters', 'bitters', true),
  ('Syrup', 'syrup', true),
  -- mixers: recipes can use them, but they're never in the inventory
  ('Ginger beer', 'mixer', false),
  ('Tonic water', 'mixer', false),
  ('Soda water', 'mixer', false),
  ('Cola', 'mixer', false),
  ('Lime juice', 'mixer', false),
  ('Lemon juice', 'mixer', false),
  ('Orange juice', 'mixer', false),
  ('Cranberry juice', 'mixer', false),
  ('Grapefruit soda', 'mixer', false),
  ('Egg white', 'mixer', false),
  ('Mint', 'mixer', false);

-- Level 2: children, matched to their parent by name.
insert into public.ingredients (name, parent_id, kind, is_tracked)
select v.name, p.id, p.kind, true
from (values
  ('White rum', 'Rum'),
  ('Dark rum', 'Rum'),
  ('Spiced rum', 'Rum'),
  ('Overproof rum', 'Rum'),
  ('Blanco tequila', 'Tequila'),
  ('Reposado tequila', 'Tequila'),
  ('Añejo tequila', 'Tequila'),
  ('Bourbon', 'Whiskey'),
  ('Rye whiskey', 'Whiskey'),
  ('American whiskey', 'Whiskey'),
  ('Irish whiskey', 'Whiskey'),
  ('Scotch', 'Whiskey'),
  ('Canadian whisky', 'Whiskey'),
  ('Welsh whisky', 'Whiskey'),
  ('Flavored whiskey', 'Whiskey'),
  ('Cognac', 'Brandy'),
  ('Triple sec', 'Orange liqueur'),
  ('Blue curaçao', 'Orange liqueur'),
  ('Aperol', 'Bitter aperitivo'),
  ('Campari', 'Bitter aperitivo'),
  ('Port', 'Fortified wine'),
  ('Sherry', 'Fortified wine'),
  ('Dry vermouth', 'Fortified wine'),
  ('Sweet vermouth', 'Fortified wine'),
  ('Aromatic bitters', 'Bitters'),
  ('Orange bitters', 'Bitters'),
  ('Simple syrup', 'Syrup'),
  ('Honey syrup', 'Syrup'),
  ('Agave syrup', 'Syrup'),
  ('Grenadine', 'Syrup')
) as v (name, parent)
join public.ingredients p on p.name = v.parent;

-- Level 3.
insert into public.ingredients (name, parent_id, kind, is_tracked)
select v.name, p.id, p.kind, true
from (values
  ('Single malt scotch', 'Scotch'),
  ('Blended scotch', 'Scotch')
) as v (name, parent)
join public.ingredients p on p.name = v.parent;
