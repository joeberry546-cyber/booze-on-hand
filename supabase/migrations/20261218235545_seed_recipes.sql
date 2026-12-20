-- =====================================================================
-- Booze on Hand: 10 starter recipes.
-- Amounts are in ounces unless the unit says otherwise.
-- Recipes point at the most general ingredient that works, so for
-- example the Margarita asks for "Orange liqueur" and any triple sec,
-- curaçao or Grand Marnier underneath it will do.
-- =====================================================================

-- A mixer the Shirley Temple needs that wasn't in the list yet.
insert into public.ingredients (name, kind, is_tracked) values
  ('Lemon-lime soda', 'mixer', false);


-- The recipes themselves.
insert into public.recipes (name, is_mocktail, glass, garnish, instructions) values
  ('Moscow mule', false, 'Copper mug', 'Lime wheel',
   'Fill a mug with ice. Add vodka and lime juice, top with ginger beer, and give it a gentle stir.'),
  ('Old fashioned', false, 'Rocks glass', 'Orange peel and a cherry',
   'Stir bourbon, syrup and bitters with ice until well chilled. Strain over one large ice cube. Twist the orange peel over the top and drop it in.'),
  ('Whiskey sour', false, 'Rocks glass', 'Cherry, or a few drops of bitters on the foam',
   'If using egg white, shake everything without ice first for 10 seconds. Add ice and shake hard. Strain over fresh ice.'),
  ('Margarita', false, 'Rocks glass or coupe', 'Lime wheel and a salt rim',
   'Rub a lime wedge around the rim and dip it in salt. Shake everything with ice and strain into the glass (over fresh ice if using a rocks glass).'),
  ('Daiquiri', false, 'Coupe', 'Lime wheel',
   'Shake everything hard with ice and strain into a chilled coupe.'),
  ('Mojito', false, 'Highball', 'Mint sprig',
   'Gently press the mint with the syrup and lime juice in the glass (don''t shred it). Add rum, fill with crushed ice, stir, and top with soda water.'),
  ('Tom Collins', false, 'Collins glass', 'Lemon wheel and a cherry',
   'Shake gin, lemon juice and syrup with ice. Strain into a glass full of ice and top with soda water.'),
  ('Aperol spritz', false, 'Wine glass', 'Orange slice',
   'Fill a wine glass with ice. Add the sparkling wine, then the Aperol, then a splash of soda water. Stir once.'),
  ('Ginger lime fizz', true, 'Highball', 'Lime wheel and mint',
   'Fill a glass with ice. Add lime juice and syrup, top with ginger beer, and stir gently. A non-alcoholic cousin of the Moscow mule.'),
  ('Shirley Temple', true, 'Highball', 'Maraschino cherries',
   'Fill a glass with ice and add the lemon-lime soda. Pour the grenadine in slowly so it sinks, add a squeeze of lime if you like, and garnish.');


-- What goes in each one, matched by name.
-- Columns: recipe, ingredient, amount, unit, optional, order
insert into public.recipe_ingredients (recipe_id, ingredient_id, amount, unit, is_optional, sort_order)
select r.id, i.id, v.amount, v.unit, v.is_optional, v.sort_order
from (values
  ('Moscow mule',      'Vodka',            2,     'oz',     false, 1),
  ('Moscow mule',      'Lime juice',       0.5,   'oz',     false, 2),
  ('Moscow mule',      'Ginger beer',      4,     'oz',     false, 3),

  ('Old fashioned',    'Bourbon',          2,     'oz',     false, 1),
  ('Old fashioned',    'Simple syrup',     0.25,  'oz',     false, 2),
  ('Old fashioned',    'Aromatic bitters', 2,     'dashes', false, 3),
  ('Old fashioned',    'Orange bitters',   1,     'dash',   true,  4),

  ('Whiskey sour',     'Bourbon',          2,     'oz',     false, 1),
  ('Whiskey sour',     'Lemon juice',      0.75,  'oz',     false, 2),
  ('Whiskey sour',     'Simple syrup',     0.75,  'oz',     false, 3),
  ('Whiskey sour',     'Egg white',        1,     null,     true,  4),

  ('Margarita',        'Blanco tequila',   2,     'oz',     false, 1),
  ('Margarita',        'Lime juice',       1,     'oz',     false, 2),
  ('Margarita',        'Orange liqueur',   0.75,  'oz',     false, 3),
  ('Margarita',        'Agave syrup',      0.25,  'oz',     true,  4),

  ('Daiquiri',         'White rum',        2,     'oz',     false, 1),
  ('Daiquiri',         'Lime juice',       1,     'oz',     false, 2),
  ('Daiquiri',         'Simple syrup',     0.75,  'oz',     false, 3),

  ('Mojito',           'White rum',        2,     'oz',     false, 1),
  ('Mojito',           'Lime juice',       0.75,  'oz',     false, 2),
  ('Mojito',           'Simple syrup',     0.75,  'oz',     false, 3),
  ('Mojito',           'Mint',             8,     'leaves', false, 4),
  ('Mojito',           'Soda water',       null,  'to top', false, 5),

  ('Tom Collins',      'Gin',              2,     'oz',     false, 1),
  ('Tom Collins',      'Lemon juice',      0.75,  'oz',     false, 2),
  ('Tom Collins',      'Simple syrup',     0.5,   'oz',     false, 3),
  ('Tom Collins',      'Soda water',       null,  'to top', false, 4),

  ('Aperol spritz',    'Sparkling wine',   3,     'oz',     false, 1),
  ('Aperol spritz',    'Aperol',           2,     'oz',     false, 2),
  ('Aperol spritz',    'Soda water',       1,     'oz',     false, 3),

  ('Ginger lime fizz', 'Ginger beer',      5,     'oz',     false, 1),
  ('Ginger lime fizz', 'Lime juice',       0.75,  'oz',     false, 2),
  ('Ginger lime fizz', 'Simple syrup',     0.25,  'oz',     true,  3),

  ('Shirley Temple',   'Lemon-lime soda',  6,     'oz',     false, 1),
  ('Shirley Temple',   'Grenadine',        0.5,   'oz',     false, 2),
  ('Shirley Temple',   'Lime juice',       0.25,  'oz',     true,  3)
) as v (recipe, ingredient, amount, unit, is_optional, sort_order)
join public.recipes r on r.name = v.recipe
join public.ingredients i on i.name = v.ingredient;
