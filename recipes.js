// =====================================================================
// Booze on Hand: the Recipes tab.
//
// This file uses things defined in app.js: db, $, state, esc, toast,
// showError, ingredientOptionsHTML. Both files are plain scripts, so
// anything declared at the top level of one is visible in the other.
//
//   1. Loading recipes
//   2. What can I make?   matching recipes against your bottles
//   3. Drawing the recipe list
//   4. Recipe details pop-up
//   5. Add / edit recipe form
//   6. Helpers
// =====================================================================


// ---------------------------------------------------------------------
// 1. LOADING RECIPES
// ---------------------------------------------------------------------

async function loadRecipes() {
  // Each recipe comes back with its ingredient rows, and each row with
  // the ingredient it points at.
  const { data, error } = await db
    .from("recipes")
    .select("*, items:recipe_ingredients(*, ingredient:ingredients(*))")
    .order("name");
  if (error) return showError(error);

  for (const recipe of data) {
    recipe.items.sort((a, b) => a.sort_order - b.sort_order);
  }
  state.recipes = data;
  drawRecipeList();
}


// ---------------------------------------------------------------------
// 2. WHAT CAN I MAKE?
// ---------------------------------------------------------------------

// Which ingredients do we have? For every bottle that isn't empty, count
// its ingredient AND everything above it in the tree. So a bottle of
// Ardbeg means we have "Single malt scotch", "Scotch" and "Whiskey", and
// a recipe asking for any of those is happy.
function availableIngredientIds() {
  const have = new Set();
  for (const bottle of state.bottles) {
    if (bottle.fill_level <= 0) continue;
    let ing = state.ingredientsById[bottle.product.ingredient_id];
    while (ing) {
      have.add(ing.id);
      ing = state.ingredientsById[ing.parent_id];
    }
  }
  return have;
}

// For one recipe: which tracked ingredients are missing, and which
// untracked mixers you'll also need (those never block a recipe).
// Optional ingredients are left out of both.
function recipeStatus(recipe, have) {
  const missing = [];
  const alsoNeed = [];
  for (const item of recipe.items) {
    if (item.is_optional) continue;
    if (!item.ingredient.is_tracked) alsoNeed.push(item.ingredient);
    else if (!have.has(item.ingredient_id)) missing.push(item.ingredient);
  }
  return { missing, alsoNeed, ready: missing.length === 0 };
}


// ---------------------------------------------------------------------
// 3. DRAWING THE RECIPE LIST
// ---------------------------------------------------------------------

$("#recipe-search").addEventListener("input", drawRecipeList);
$("#recipe-filter").addEventListener("change", drawRecipeList);

function drawRecipeList() {
  const search = $("#recipe-search").value.trim().toLowerCase();
  const filter = $("#recipe-filter").value;
  const have = availableIngredientIds();

  const visible = state.recipes.filter((recipe) => {
    recipe.status = recipeStatus(recipe, have);   // remembered for the card and pop-up
    if (filter === "ready" && !recipe.status.ready) return false;
    if (filter === "mocktail" && !recipe.is_mocktail) return false;
    if (filter === "cocktail" && recipe.is_mocktail) return false;
    if (search) {
      // Search the name and every ingredient, so "gin" finds a Tom Collins.
      const words = [recipe.name, ...recipe.items.map((item) => item.ingredient.name)]
        .join(" ")
        .toLowerCase();
      if (!words.includes(search)) return false;
    }
    return true;
  });

  $("#recipe-list").innerHTML = visible.length
    ? visible.map(drawRecipeCard).join("")
    : `<p class="muted empty-note">No recipes match.</p>`;
}

function drawRecipeCard(recipe) {
  // The main ingredients (not optional ones) as a short summary line.
  const summary = recipe.items
    .filter((item) => !item.is_optional)
    .map((item) => item.ingredient.name)
    .join(", ");
  const tag = recipe.is_mocktail ? `<span class="badge mocktail">Mocktail</span>` : "";
  const { ready, missing } = recipe.status;
  const status = ready
    ? `<span class="badge ready">✓ Ready</span>`
    : `<span class="badge missing">Missing ${missing.length}</span>`;

  return `
    <button class="bottle recipe-card" data-id="${recipe.id}">
      <div class="bottle-text">
        <strong>${esc(recipe.name)}</strong> ${tag}
        <span class="muted">${esc(summary)}</span>
      </div>
      <div class="recipe-status">${status}</div>
    </button>`;
}

$("#recipe-list").addEventListener("click", (event) => {
  const card = event.target.closest(".recipe-card");
  if (card) openRecipe(Number(card.dataset.id));
});


// ---------------------------------------------------------------------
// 4. RECIPE DETAILS POP-UP
// ---------------------------------------------------------------------

let openRecipeId = null;

function openRecipe(id) {
  const recipe = state.recipes.find((r) => r.id === id);
  openRecipeId = id;
  const have = availableIngredientIds();

  $("#rd-title").textContent = recipe.name;
  $("#rd-subtitle").textContent = [recipe.is_mocktail ? "Mocktail" : null, recipe.glass]
    .filter(Boolean)
    .join(" · ");

  // One line per ingredient, each with a 🛒 button.
  $("#rd-ingredients").innerHTML = recipe.items
    .map((item) => {
      const amount = [formatAmount(item.amount), item.unit].filter(Boolean).join(" ");
      const tags = [
        item.is_optional ? `<span class="tag">optional</span>` : "",
        item.ingredient.is_tracked ? "" : `<span class="tag">not tracked</span>`,
      ].join("");
      // ✓ if you have it, ✗ if not, nothing for untracked mixers.
      let mark = "";
      if (item.ingredient.is_tracked) {
        mark = have.has(item.ingredient_id)
          ? `<span class="mark have" title="You have this">✓</span>`
          : `<span class="mark lack" title="You don't have this">✗</span>`;
      }
      return `
        <li>
          ${mark}
          <span class="amount">${esc(amount)}</span>
          <span class="ing-name">${esc(item.ingredient.name)} ${tags}</span>
          <button type="button" class="shop-button" data-ingredient="${item.ingredient_id}"
                  aria-label="Add ${esc(item.ingredient.name)} to the shopping list">🛒</button>
        </li>`;
    })
    .join("");

  $("#rd-garnish").innerHTML = recipe.garnish
    ? `<span class="muted">Garnish:</span> ${esc(recipe.garnish)}`
    : "";
  $("#rd-instructions").textContent = recipe.instructions || "";

  // The "what can I make?" summary at the top.
  const { missing, alsoNeed } = recipeStatus(recipe, have);
  let verdict = missing.length
    ? `You're missing ${missing.map((i) => i.name).join(", ")}.`
    : "✓ You have all the bottles for this one!";
  if (alsoNeed.length) verdict += ` Also need: ${alsoNeed.map((i) => i.name.toLowerCase()).join(", ")}.`;
  $("#rd-verdict").textContent = verdict;
  $("#rd-verdict").className = missing.length ? "verdict" : "verdict ready";
  $("#rd-add-missing").hidden = missing.length === 0;

  $("#recipe-dialog").showModal();
}

$("#rd-close").addEventListener("click", () => $("#recipe-dialog").close());

// Any 🛒 button adds that ingredient to the shopping list.
$("#rd-ingredients").addEventListener("click", async (event) => {
  const button = event.target.closest(".shop-button");
  if (!button) return;
  await addToShoppingList({ ingredientId: Number(button.dataset.ingredient) });   // in shopping.js
});

// "Add what's missing" puts every missing bottle on the list at once.
$("#rd-add-missing").addEventListener("click", async () => {
  const recipe = state.recipes.find((r) => r.id === openRecipeId);
  const { missing } = recipeStatus(recipe, availableIngredientIds());
  let added = 0;
  for (const ingredient of missing) {
    if (await addToShoppingList({ ingredientId: ingredient.id, quiet: true })) added++;
  }
  toast(added ? `Added ${added} to the shopping list 🛒` : "Those are already on the shopping list");
});

$("#rd-edit").addEventListener("click", () => {
  $("#recipe-dialog").close();
  openRecipeForm(openRecipeId);
});

$("#rd-delete").addEventListener("click", async () => {
  const recipe = state.recipes.find((r) => r.id === openRecipeId);
  if (!confirm(`Delete the ${recipe.name} recipe?`)) return;

  // Its ingredient rows go too ("on delete cascade" in the database).
  const { error } = await db.from("recipes").delete().eq("id", openRecipeId);
  if (error) return showError(error);

  $("#recipe-dialog").close();
  toast("Recipe deleted");
  loadRecipes();
});


// ---------------------------------------------------------------------
// 5. ADD / EDIT RECIPE FORM
// ---------------------------------------------------------------------

let editingRecipeId = null;   // null when adding a new recipe

// Called with a recipe id to edit it, or null to add a new one.
function openRecipeForm(id) {
  editingRecipeId = id;
  const recipe = id ? state.recipes.find((r) => r.id === id) : null;
  const form = $("#recipe-form");

  form.reset();
  $("#rf-heading").textContent = recipe ? `Edit ${recipe.name}` : "Add a recipe";
  form.elements.name.value = recipe?.name || "";
  form.elements.is_mocktail.checked = recipe?.is_mocktail || false;
  form.elements.glass.value = recipe?.glass || "";
  form.elements.garnish.value = recipe?.garnish || "";
  form.elements.instructions.value = recipe?.instructions || "";

  // Ingredient rows: the recipe's own, or three blank ones to start.
  $("#rf-rows").innerHTML = "";
  if (recipe) recipe.items.forEach(addIngredientRow);
  else for (let i = 0; i < 3; i++) addIngredientRow();

  $("#recipe-form-dialog").showModal();
}

// One row of the ingredient list: what, how much, unit, optional, remove.
function addIngredientRow(item = null) {
  const row = document.createElement("div");
  row.className = "ing-row";
  row.innerHTML = `
    <select class="ir-ingredient" aria-label="Ingredient">
      ${ingredientOptionsHTML({ includeMixers: true, selectedId: item?.ingredient_id })}
    </select>
    <div class="ir-line">
      <input class="ir-amount" type="number" step="any" min="0" placeholder="Amt"
             aria-label="Amount" value="${item?.amount ?? ""}">
      <input class="ir-unit" type="text" list="unit-suggestions" placeholder="oz"
             aria-label="Unit" value="${esc(item?.unit ?? "oz")}">
      <label class="toggle small"><input class="ir-optional" type="checkbox"
             ${item?.is_optional ? "checked" : ""}> optional</label>
      <button type="button" class="link ir-remove" aria-label="Remove this ingredient">✕</button>
    </div>`;
  row.querySelector(".ir-remove").addEventListener("click", () => row.remove());
  $("#rf-rows").appendChild(row);
}

$("#rf-add-row").addEventListener("click", () => addIngredientRow());
$("#rf-close").addEventListener("click", () => $("#recipe-form-dialog").close());

// "Can't find an ingredient?" adds a brand-new one to the ingredients table.
$("#ni-add").addEventListener("click", async () => {
  const name = $("#ni-name").value.trim();
  const kind = $("#ni-kind").value;
  if (!name) return toast("Type a name first");

  const { data, error } = await db
    .from("ingredients")
    .insert({ name, kind, is_tracked: kind !== "mixer" })
    .select()
    .single();
  if (error) return showError(error);

  // Remember it locally, then refresh every row's dropdown (keeping choices).
  state.ingredients.push(data);
  state.ingredientsById[data.id] = data;
  document.querySelectorAll(".ir-ingredient").forEach((select) => {
    const chosen = Number(select.value) || null;
    select.innerHTML = ingredientOptionsHTML({ includeMixers: true, selectedId: chosen });
  });
  $("#ni-name").value = "";
  toast(`Added ${name}. Pick it in an ingredient row.`);
});

$("#recipe-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.target;

  const recipeFields = {
    name: form.elements.name.value.trim(),
    is_mocktail: form.elements.is_mocktail.checked,
    glass: form.elements.glass.value.trim() || null,
    garnish: form.elements.garnish.value.trim() || null,
    instructions: form.elements.instructions.value.trim() || null,
  };

  // Read the ingredient rows, skipping any left blank.
  const items = [...document.querySelectorAll(".ing-row")]
    .map((row, index) => ({
      ingredient_id: Number(row.querySelector(".ir-ingredient").value) || null,
      amount: row.querySelector(".ir-amount").value === "" ? null : Number(row.querySelector(".ir-amount").value),
      unit: row.querySelector(".ir-unit").value.trim() || null,
      is_optional: row.querySelector(".ir-optional").checked,
      sort_order: index + 1,
    }))
    .filter((item) => item.ingredient_id);
  if (!items.length) return toast("Add at least one ingredient");

  // Save the recipe itself (update it, or insert a new one).
  let recipeId = editingRecipeId;
  if (recipeId) {
    const { error } = await db.from("recipes").update(recipeFields).eq("id", recipeId);
    if (error) return showError(error);
    // Simplest way to save edited ingredients: clear them and write them again.
    const { error: clearError } = await db.from("recipe_ingredients").delete().eq("recipe_id", recipeId);
    if (clearError) return showError(clearError);
  } else {
    const { data, error } = await db.from("recipes").insert(recipeFields).select().single();
    if (error) return showError(error);
    recipeId = data.id;
  }

  // Then its ingredients.
  const { error } = await db
    .from("recipe_ingredients")
    .insert(items.map((item) => ({ ...item, recipe_id: recipeId })));
  if (error) return showError(error);

  $("#recipe-form-dialog").close();
  toast(editingRecipeId ? "Recipe updated" : "Recipe added 🍹");
  loadRecipes();
});


// ---------------------------------------------------------------------
// 6. HELPERS
// ---------------------------------------------------------------------

// 0.75 → "¾", 1.5 → "1½", 2 → "2". Leaves other numbers as they are.
function formatAmount(amount) {
  if (amount === null || amount === undefined) return "";
  const whole = Math.floor(amount);
  const fractions = { 0.25: "¼", 0.5: "½", 0.75: "¾" };
  const rest = Math.round((amount - whole) * 100) / 100;
  if (rest === 0) return String(whole);
  if (fractions[rest]) return (whole || "") + fractions[rest];
  return String(amount);
}
