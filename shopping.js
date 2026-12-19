// =====================================================================
// Booze on Hand: the Shopping tab.
//
// Like recipes.js, this uses db, $, state, esc, toast, showError,
// todayISO and openAddBottle from app.js.
//
//   1. Loading the list
//   2. Adding to the list (used by the other tabs too)
//   3. Drawing the list
//   4. Checking items off, removing, clearing
// =====================================================================


// ---------------------------------------------------------------------
// 1. LOADING THE LIST
// ---------------------------------------------------------------------

async function loadShopping() {
  // Each item may point at an ingredient ("Dry vermouth"), a specific
  // product ("Bacardi Superior"), or just be free text ("ice").
  const { data, error } = await db
    .from("shopping_list")
    .select("*, ingredient:ingredients(*), product:products(*, ingredient:ingredients(*))")
    .order("created_at");
  if (error) return showError(error);

  state.shopping = data;
  drawShopping();
}


// ---------------------------------------------------------------------
// 2. ADDING TO THE LIST
// ---------------------------------------------------------------------

// Used by the 🛒 buttons on the Bottles and Recipes tabs.
// Returns true if something was added. "quiet" skips the pop-up message
// (handy when adding several things in a row).
async function addToShoppingList({ ingredientId = null, productId = null, quiet = false }) {
  // Is it already on the list and not yet bought? Then don't add it twice.
  const already = state.shopping.find((item) =>
    !item.is_done &&
    (productId ? item.product_id === productId
               : item.ingredient_id === ingredientId && !item.product_id)
  );
  const name = productId
    ? itemLabel({ product: state.bottles.find((b) => b.product_id === productId)?.product })
    : state.ingredientsById[ingredientId]?.name;

  if (already) {
    if (!quiet) toast(`${name} is already on the shopping list`);
    return false;
  }

  const { error } = await db
    .from("shopping_list")
    .insert({ ingredient_id: ingredientId, product_id: productId });
  if (error) {
    showError(error);
    return false;
  }

  if (!quiet) toast(`Added ${name} to the shopping list 🛒`);
  await loadShopping();
  return true;
}

// The box at the top of the Shopping tab, for anything at all.
$("#shopping-add").addEventListener("submit", async (event) => {
  event.preventDefault();
  const text = $("#shopping-text").value.trim();
  if (!text) return;

  const { error } = await db.from("shopping_list").insert({ item_text: text });
  if (error) return showError(error);
  $("#shopping-text").value = "";
  loadShopping();
});


// ---------------------------------------------------------------------
// 3. DRAWING THE LIST
// ---------------------------------------------------------------------

function drawShopping() {
  // Still to buy first, then checked-off items.
  const toBuy = state.shopping.filter((item) => !item.is_done);
  const done = state.shopping.filter((item) => item.is_done);

  $("#shopping-items").innerHTML = toBuy.length || done.length
    ? [...toBuy, ...done].map(drawShoppingItem).join("")
    : `<p class="muted empty-note">Your shopping list is empty.</p>`;

  $("#shopping-count").textContent = toBuy.length ? toBuy.length : "";
  $("#shopping-clear").hidden = done.length === 0;
}

function drawShoppingItem(item) {
  // A grey hint under the name, e.g. "Whiskey › Bourbon" or "mixer".
  let hint = "";
  if (item.product) hint = item.product.ingredient.name;
  else if (item.ingredient && !item.ingredient.is_tracked) hint = "mixer";
  if (item.note) hint = [hint, item.note].filter(Boolean).join(" · ");

  return `
    <li class="${item.is_done ? "done" : ""}">
      <label class="shop-check">
        <input type="checkbox" data-id="${item.id}" ${item.is_done ? "checked" : ""}>
        <span>
          ${esc(itemLabel(item))}
          ${hint ? `<span class="muted hint">${esc(hint)}</span>` : ""}
        </span>
      </label>
      <button type="button" class="link remove" data-id="${item.id}" aria-label="Remove">✕</button>
    </li>`;
}

// What to call a shopping list item.
function itemLabel(item) {
  if (item.product) {
    return [item.product.brand, item.product.flavor].filter(Boolean).join(" ") || item.product.ingredient?.name;
  }
  if (item.ingredient) return item.ingredient.name;
  return item.item_text || "";
}


// ---------------------------------------------------------------------
// 4. CHECKING OFF, REMOVING, CLEARING
// ---------------------------------------------------------------------

$("#shopping-items").addEventListener("change", async (event) => {
  if (!event.target.matches("input[type=checkbox]")) return;
  const id = Number(event.target.dataset.id);
  const isDone = event.target.checked;
  const item = state.shopping.find((i) => i.id === id);

  const { error } = await db.from("shopping_list").update({ is_done: isDone }).eq("id", id);
  if (error) return showError(error);
  await loadShopping();

  // Just bought it? Offer to put it straight into the inventory.
  if (isDone) offerRestock(item);
});

async function offerRestock(item) {
  if (item.product) {
    // A specific product: add a new full bottle in one tap, same size as last time.
    const label = itemLabel(item);
    if (!confirm(`Add a new bottle of ${label} to your bottles?`)) return;

    const lastBottle = state.bottles
      .filter((b) => b.product_id === item.product_id)
      .sort((a, b) => b.id - a.id)[0];
    const { error } = await db.from("bottles").insert({
      product_id: item.product_id,
      size_ml: lastBottle?.size_ml ?? 750,
      purchased_on: todayISO(),
    });
    if (error) return showError(error);
    toast(`Added ${label} to your bottles`);
    loadBottles();
  } else if (item.ingredient?.is_tracked) {
    // A general ingredient: open "Add a bottle" with it already picked,
    // so you can fill in the brand you actually bought.
    if (!confirm(`Add the ${item.ingredient.name} you bought to your bottles?`)) return;
    openAddBottle(item.ingredient_id);
  }
}

$("#shopping-items").addEventListener("click", async (event) => {
  const button = event.target.closest(".remove");
  if (!button) return;
  const { error } = await db.from("shopping_list").delete().eq("id", Number(button.dataset.id));
  if (error) return showError(error);
  loadShopping();
});

$("#shopping-clear").addEventListener("click", async () => {
  const { error } = await db.from("shopping_list").delete().eq("is_done", true);
  if (error) return showError(error);
  toast("Cleared checked items");
  loadShopping();
});
