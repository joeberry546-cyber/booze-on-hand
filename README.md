# Booze on Hand

A small website for tracking the bottles we have, storing cocktail and mocktail
recipes, and (later) suggesting drinks and building a shopping list.

## How it's put together

| Piece | What it is |
|---|---|
| `index.html`, `app.js`, `recipes.js`, `shopping.js`, `categories.js`, `styles.css`, `config.js` | The website itself (`app.js` is sign-in and the Bottles tab, `recipes.js` the Recipes tab, `shopping.js` the Shopping tab, `categories.js` the Categories editor): plain HTML, CSS and JavaScript, no framework. Netlify serves these files. |
| `supabase/migrations/` | The database, written as SQL. Each file is one change, applied in name order. Never edit an old one: add a new file instead. |
| `data/` | One-time data from the old Google Sheet, cleaned up for import. |

## The database in one picture

```
ingredients (tree: Whiskey > Scotch > Single malt scotch; mixers are untracked)
   ├── products (brand + flavor, with your 5-star rating and note)
   │      └── bottles (every bottle ever bought; empty ones stay for history)
   ├── recipe_ingredients ── recipes
   └── shopping_list
```

## Plan

1. Foundations: folder, repo, Supabase schema, import the sheet  ✓
2. Inventory page with sign-in for Alyssa and Jen, live on Netlify  ✓
3. Recipes: 10 starter drinks plus an "add your own" form  ✓
4. "What can I make?" and a shopping list  ✓

## Trying it on your computer

In VS Code, right-click `index.html` and choose **Open with Live Server**
(install the Live Server extension first). Sign in with the email and password
you set up under Authentication > Users in Supabase.
