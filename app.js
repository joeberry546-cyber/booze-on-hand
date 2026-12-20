// =====================================================================
// Booze on Hand: the inventory page.
//
// How this file is organized:
//   1. Setup           connect to Supabase, grab page elements
//   2. Sign in / out   switch between the two screens
//   3. Loading data    fetch ingredients and bottles from the database
//   4. Drawing         turn the data into the list you see
//   5. Bottle details  the pop-up for one bottle
//   6. Adding bottles  the "+" pop-up
//   7. Little helpers
//
// The Recipes tab lives in recipes.js and the Shopping tab in shopping.js.
// Both use the helpers in here.
// =====================================================================


// ---------------------------------------------------------------------
// 1. SETUP
// ---------------------------------------------------------------------

// SUPABASE_URL and SUPABASE_KEY come from config.js.
const db = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

// A shortcut: $("#search") finds the element with id="search".
const $ = (selector) => document.querySelector(selector);

// Everything we've loaded, kept here so filtering doesn't need the database.
const state = {
  ingredients: [],        // every ingredient row
  ingredientsById: {},    // the same rows, looked up by id
  bottles: [],            // every bottle, each with its product and ingredient attached
  openBottle: null,       // the bottle shown in the details pop-up
  draftRating: null,      // the star rating being edited in the pop-up
  recipes: [],            // every recipe, with its ingredients attached (see recipes.js)
  shopping: [],           // the shopping list (see shopping.js)
  tab: "bottles",         // which tab is showing: "bottles", "recipes" or "shopping"
};

// The order categories appear in on the page.
const KIND_ORDER = ["spirit", "liqueur", "wine", "bitters", "syrup", "mixer", "other"];
const KIND_LABELS = { spirit: "Spirits", liqueur: "Liqueurs", wine: "Wine", bitters: "Bitters",
                      syrup: "Syrups", mixer: "Mixers (not tracked)", other: "Other" };


// ---------------------------------------------------------------------
// 2. SIGN IN / SIGN OUT
// ---------------------------------------------------------------------

// Supabase tells us whenever someone signs in or out (and once at startup).
// We only start listening once the whole page is ready (DOMContentLoaded),
// so recipes.js, shopping.js and categories.js have all loaded first.
document.addEventListener("DOMContentLoaded", () => {
  db.auth.onAuthStateChange((event, session) => {
    if (session) {
      showScreen("inventory");
      // setTimeout lets Supabase finish its own work before we query.
      setTimeout(loadEverything, 0);
    } else {
      showScreen("signin");
    }
  });
});

$("#signin-form").addEventListener("submit", async (event) => {
  event.preventDefault();              // stop the browser reloading the page
  const form = new FormData(event.target);
  $("#signin-error").hidden = true;

  const { error } = await db.auth.signInWithPassword({
    email: form.get("email"),
    password: form.get("password"),
  });

  if (error) {
    $("#signin-error").textContent = error.message;
    $("#signin-error").hidden = false;
  }
});

$("#signout-button").addEventListener("click", () => db.auth.signOut());

function showScreen(name) {
  $("#signin-screen").hidden = name !== "signin";
  $("#inventory-screen").hidden = name !== "inventory";
}

// The Bottles / Recipes tabs.
document.querySelectorAll(".tabs button").forEach((tabButton) =>
  tabButton.addEventListener("click", () => showTab(tabButton.dataset.tab))
);

function showTab(name) {
  state.tab = name;
  $("#bottles-view").hidden = name !== "bottles";
  $("#recipes-view").hidden = name !== "recipes";
  $("#shopping-view").hidden = name !== "shopping";
  $("#add-button").hidden = name === "shopping";   // the list has its own add box
  document.querySelectorAll(".tabs button").forEach((b) =>
    b.classList.toggle("active", b.dataset.tab === name)
  );
  window.scrollTo(0, 0);
}


// ---------------------------------------------------------------------
// 3. LOADING DATA
// ---------------------------------------------------------------------

async function loadEverything() {
  await loadIngredients();
  // loadRecipes is in recipes.js, loadShopping in shopping.js.
  await Promise.all([loadBottles(), loadRecipes(), loadShopping()]);
}

async function loadIngredients() {
  const { data, error } = await db.from("ingredients").select("*").order("name");
  if (error) return showError(error);

  state.ingredients = data;
  state.ingredientsById = {};
  for (const ing of data) state.ingredientsById[ing.id] = ing;
}

async function loadBottles() {
  // This is like a SQL join: each bottle comes back with its product, and
  // each product with its ingredient, all in one request.
  const { data, error } = await db
    .from("bottles")
    .select("*, product:products(*, ingredient:ingredients(*))");
  if (error) return showError(error);

  state.bottles = data;
  drawList();
  // Recipe badges depend on which bottles we have, so redraw those too.
  if (state.recipes.length) drawRecipeList();
}


// ---------------------------------------------------------------------
// 4. DRAWING THE LIST
// ---------------------------------------------------------------------

// Redraw whenever a filter changes.
$("#search").addEventListener("input", drawList);
$("#kind-filter").addEventListener("change", drawList);
$("#show-empty").addEventListener("change", drawList);

function drawList() {
  const search = $("#search").value.trim().toLowerCase();
  const kind = $("#kind-filter").value;
  const showEmpty = $("#show-empty").checked;

  // Step 1: keep only the bottles that pass every filter.
  const visible = state.bottles.filter((bottle) => {
    const ing = bottle.product.ingredient;
    if (!showEmpty && bottle.fill_level <= 0) return false;
    if (kind && ing.kind !== kind) return false;
    if (search) {
      const words = [bottle.product.brand, bottle.product.flavor, ing.name, topCategory(ing).name, bottle.location]
        .join(" ")
        .toLowerCase();
      if (!words.includes(search)) return false;
    }
    return true;
  });

  // Step 2: group them by top-level category (Whiskey, Rum, Bitters…).
  const groups = {};
  for (const bottle of visible) {
    const top = topCategory(bottle.product.ingredient);
    if (!groups[top.name]) groups[top.name] = { top, bottles: [] };
    groups[top.name].bottles.push(bottle);
  }

  // Step 3: sort the groups, and the bottles inside each group.
  const sortedGroups = Object.values(groups).sort(
    (a, b) => kindRank(a.top.kind) - kindRank(b.top.kind) || a.top.name.localeCompare(b.top.name)
  );
  for (const group of sortedGroups) {
    group.bottles.sort((a, b) => bottleTitle(a).localeCompare(bottleTitle(b)));
  }

  // Step 4: build the HTML.
  $("#bottle-list").innerHTML = sortedGroups.length
    ? sortedGroups.map(drawGroup).join("")
    : `<p class="muted empty-note">No bottles match.</p>`;

  const onHand = state.bottles.filter((b) => b.fill_level > 0).length;
  const empty = state.bottles.length - onHand;
  $("#summary").textContent = `${onHand} bottles on hand` + (empty ? ` · ${empty} empty` : "");
}

// Each category is a <details> box you can tap to fold away. Which ones
// you've folded is remembered on this device (in localStorage), so they
// stay folded next time. While you're searching, everything opens up.
const collapsed = new Set(JSON.parse(localStorage.getItem("collapsedGroups") || "[]"));

function drawGroup(group) {
  const searching = $("#search").value.trim() !== "";
  const open = searching || !collapsed.has(group.top.name) ? "open" : "";
  return `
    <details class="group" data-name="${esc(group.top.name)}" ${open}>
      <summary><h2>${esc(group.top.name)} <span class="count">${group.bottles.length}</span></h2></summary>
      ${group.bottles.map(drawBottleCard).join("")}
    </details>`;
}

// "toggle" doesn't bubble up like a click does, so listen in the capture phase.
$("#bottle-list").addEventListener("toggle", (event) => {
  const box = event.target;
  if (!box.matches("details.group") || $("#search").value.trim()) return;
  if (box.open) collapsed.delete(box.dataset.name);
  else collapsed.add(box.dataset.name);
  localStorage.setItem("collapsedGroups", JSON.stringify([...collapsed]));
}, true);

function drawBottleCard(bottle) {
  const p = bottle.product;
  const pct = Math.round(bottle.fill_level * 100);
  const details = bottleDetails(bottle);

  let badge = "";
  if (bottle.fill_level <= 0) badge = `<span class="badge empty">Empty</span>`;
  else if (bottle.is_sealed) badge = `<span class="badge sealed">Sealed</span>`;

  const stars = p.rating ? `<span class="mini-stars">${"★".repeat(p.rating)}</span>` : "";

  return `
    <button class="bottle ${bottle.fill_level <= 0 ? "is-empty" : ""}" data-id="${bottle.id}">
      <div class="bottle-text">
        <strong>${esc(bottleTitle(bottle))}</strong> ${stars}
        <span class="muted">${esc(details)}</span>
      </div>
      <div class="bottle-fill">
        ${badge || `<span class="pct">${pct}%</span>`}
        <div class="bar"><div style="width:${pct}%"></div></div>
      </div>
    </button>`;
}

// Clicking any bottle card opens its details. (One listener for the whole
// list is simpler than one per card, and keeps working after a redraw.)
$("#bottle-list").addEventListener("click", (event) => {
  const card = event.target.closest(".bottle");
  if (card) openBottle(Number(card.dataset.id));
});


// ---------------------------------------------------------------------
// 5. BOTTLE DETAILS POP-UP
// ---------------------------------------------------------------------

function openBottle(id) {
  const bottle = state.bottles.find((b) => b.id === id);
  state.openBottle = bottle;
  state.draftRating = bottle.product.rating;

  const p = bottle.product;
  $("#bd-title").textContent = bottleTitle(bottle);
  $("#bd-subtitle").textContent = bottleDetails(bottle);

  setFillSlider(Math.round(bottle.fill_level * 100));
  state.startingSliderValue = Number($("#bd-fill").value);   // see newFillLevel()
  $("#bd-location").value = bottle.location || "";
  $("#bd-notes").value = bottle.notes || "";
  $("#bd-rating-note").value = p.rating_note || "";
  drawStars();

  // The "Edit bottle details" section (closed until you tap it).
  fillIngredientPicker();   // also refreshes brand suggestions
  $("#bd-edit-details").open = false;
  $("#bd-ingredient").innerHTML = ingredientOptionsHTML({ includeMixers: false, selectedId: p.ingredient_id });
  $("#bd-brand").value = p.brand || "";
  $("#bd-flavor").value = p.flavor || "";
  $("#bd-size").value = bottle.size_ml || "";
  $("#bd-purchased").value = bottle.purchased_on || "";

  // History: every bottle we have (or had) of this same product.
  const all = state.bottles.filter((b) => b.product_id === bottle.product_id);
  const onHand = all.filter((b) => b.fill_level > 0).length;
  const dates = all.map((b) => b.purchased_on).filter(Boolean).sort();
  let history = `You've had ${all.length} bottle${all.length === 1 ? "" : "s"} of this, ${onHand} on hand now.`;
  if (dates.length) history += ` Last bought ${formatDate(dates[dates.length - 1])}.`;
  $("#bd-history").textContent = history;

  $("#bottle-dialog").showModal();
}

$("#bd-close").addEventListener("click", () => $("#bottle-dialog").close());
// Pressing Enter in a text box saves, same as the Save button.
$("#bd-form").addEventListener("submit", (e) => { e.preventDefault(); $("#bd-save").click(); });

// The slider and the quick buttons both set the fill level.
$("#bd-fill").addEventListener("input", (e) => setFillSlider(Number(e.target.value)));
document.querySelectorAll(".quick-fill button").forEach((btn) =>
  btn.addEventListener("click", () => setFillSlider(Number(btn.dataset.fill)))
);

// The slider moves in 5% steps, so a bottle saved at 33% would show as 35%.
// Only use the slider's value if you actually changed it.
function newFillLevel(bottle) {
  const pct = Number($("#bd-fill").value);
  return pct === state.startingSliderValue ? bottle.fill_level : pct / 100;
}

function setFillSlider(pct) {
  $("#bd-fill").value = pct;
  $("#bd-fill-label").textContent = pct === 0 ? "Empty" : `${pct}%`;
}

// Five clickable stars. Clicking the current rating again clears it.
function drawStars() {
  const stars = $("#bd-stars");
  stars.innerHTML = "";
  for (let n = 1; n <= 5; n++) {
    const star = document.createElement("button");
    star.type = "button";
    star.textContent = n <= (state.draftRating || 0) ? "★" : "☆";
    star.setAttribute("aria-label", `${n} star${n > 1 ? "s" : ""}`);
    star.addEventListener("click", () => {
      state.draftRating = state.draftRating === n ? null : n;
      drawStars();
    });
    stars.appendChild(star);
  }
}

$("#bd-save").addEventListener("click", async () => {
  const bottle = state.openBottle;
  const p = bottle.product;

  // Did the name change (what it is, brand or flavor)?
  const ingredientId = Number($("#bd-ingredient").value) || p.ingredient_id;
  const brand = $("#bd-brand").value.trim() || null;
  const flavor = $("#bd-flavor").value.trim() || null;
  let productId = bottle.product_id;

  // (Exact comparison here, so fixing just the capitals still saves.)
  if (ingredientId !== p.ingredient_id || brand !== p.brand || flavor !== p.flavor) {
    // If another product already has that name, move this bottle there
    // (so the two histories join up). Otherwise just fix this product's name.
    const { data: candidates, error } = await db
      .from("products")
      .select("id, brand, flavor")
      .eq("ingredient_id", ingredientId);
    if (error) return showError(error);

    const match = candidates.find((c) => c.id !== p.id && sameText(c.brand, brand) && sameText(c.flavor, flavor));
    if (match) {
      productId = match.id;
    } else {
      const { error: renameError } = await db
        .from("products")
        .update({ ingredient_id: ingredientId, brand, flavor })
        .eq("id", p.id);
      if (renameError) return showError(renameError);
    }
  }

  // Two updates: the bottle itself, and the product (for the rating).
  const bottleUpdate = db.from("bottles").update({
    product_id: productId,
    size_ml: Number($("#bd-size").value) || null,
    purchased_on: $("#bd-purchased").value || null,
    fill_level: newFillLevel(bottle),
    location: $("#bd-location").value.trim() || null,
    notes: $("#bd-notes").value.trim() || null,
  }).eq("id", bottle.id);

  // The rating belongs to the product. If the bottle just moved to another
  // product, leave that product's own rating alone.
  const productUpdate = productId !== p.id ? null : db.from("products").update({
    rating: state.draftRating,
    rating_note: $("#bd-rating-note").value.trim() || null,
  }).eq("id", productId);

  // Promise.all runs both at the same time and waits for both.
  const results = (await Promise.all([bottleUpdate, productUpdate])).filter(Boolean);
  const failed = results.find((r) => r.error);
  if (failed) return showError(failed.error);

  $("#bottle-dialog").close();
  toast("Saved");
  loadBottles();
});

$("#bd-shop").addEventListener("click", () => {
  const bottle = state.openBottle;
  // addToShoppingList is in shopping.js.
  addToShoppingList({ productId: bottle.product_id, ingredientId: bottle.product.ingredient_id });
});

$("#bd-another").addEventListener("click", async () => {
  const bottle = state.openBottle;
  const { error } = await db.from("bottles").insert({
    product_id: bottle.product_id,
    size_ml: bottle.size_ml,
    location: bottle.location,
    purchased_on: todayISO(),
  });
  if (error) return showError(error);

  $("#bottle-dialog").close();
  toast("Added a new full bottle");
  loadBottles();
});

$("#bd-delete").addEventListener("click", async () => {
  if (!confirm("Delete this bottle for good? (To keep its history, set it to Empty instead.)")) return;
  const { error } = await db.from("bottles").delete().eq("id", state.openBottle.id);
  if (error) return showError(error);

  $("#bottle-dialog").close();
  toast("Deleted");
  loadBottles();
});


// ---------------------------------------------------------------------
// 6. ADDING A BOTTLE
// ---------------------------------------------------------------------

$("#add-button").addEventListener("click", () => {
  // On the Recipes tab, the + button adds a recipe instead (see recipes.js).
  if (state.tab === "recipes") return openRecipeForm(null);
  openAddBottle();
});

// Open "Add a bottle", optionally with the ingredient already chosen
// (the shopping list uses that when you check off something you bought).
function openAddBottle(ingredientId = null) {
  fillIngredientPicker();   // refresh, so brand suggestions include recent adds
  $("#add-form").reset();
  if (ingredientId) $("#add-ingredient").value = ingredientId;
  $("#add-form").elements.purchased_on.value = ingredientId ? todayISO() : "";
  $("#add-dialog").showModal();
}
$("#add-close").addEventListener("click", () => $("#add-dialog").close());

// Build the "What is it?" dropdown, grouped by kind, showing each
// ingredient's path (e.g. "Whiskey › Scotch › Single malt scotch").
function fillIngredientPicker() {
  // Only tracked ingredients: mixers never go in the inventory.
  $("#add-ingredient").innerHTML = ingredientOptionsHTML({ includeMixers: false });

  // Suggest brands we already know, to keep spelling consistent.
  const brands = [...new Set(state.bottles.map((b) => b.product.brand).filter(Boolean))].sort();
  $("#brand-suggestions").innerHTML = brands.map((b) => `<option value="${esc(b)}">`).join("");
}

$("#add-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = new FormData(event.target);
  const ingredientId = Number(form.get("ingredient_id"));
  const brand = form.get("brand").trim() || null;
  const flavor = form.get("flavor").trim() || null;
  const count = Math.max(1, Number(form.get("count")) || 1);

  // Find the product if we've had it before, so its history and rating carry on.
  const { data: candidates, error: findError } = await db
    .from("products")
    .select("id, brand, flavor")
    .eq("ingredient_id", ingredientId);
  if (findError) return showError(findError);

  let product = candidates.find((p) => sameText(p.brand, brand) && sameText(p.flavor, flavor));

  // ...or create it if it's new.
  if (!product) {
    const { data, error } = await db
      .from("products")
      .insert({ ingredient_id: ingredientId, brand, flavor })
      .select()
      .single();
    if (error) return showError(error);
    product = data;
  }

  // One row per physical bottle.
  const newBottles = [];
  for (let i = 0; i < count; i++) {
    newBottles.push({
      product_id: product.id,
      size_ml: Number(form.get("size_ml")) || null,
      purchased_on: form.get("purchased_on") || null,
    });
  }
  const { error } = await db.from("bottles").insert(newBottles);
  if (error) return showError(error);

  $("#add-dialog").close();
  toast(count > 1 ? `Added ${count} bottles` : "Added");
  loadBottles();
});


// ---------------------------------------------------------------------
// 7. LITTLE HELPERS
// ---------------------------------------------------------------------

// The <option>s for an ingredient dropdown, grouped by kind, each showing
// its path (e.g. "Whiskey › Scotch › Single malt scotch").
// Used by "Add a bottle" here and by the recipe form in recipes.js.
function ingredientOptionsHTML({ includeMixers, selectedId = null }) {
  let html = `<option value="">Choose…</option>`;
  for (const kind of KIND_ORDER) {
    if (kind === "mixer" && !includeMixers) continue;
    const inKind = state.ingredients
      .filter((i) => i.kind === kind && (includeMixers || i.is_tracked))
      .map((i) => ({ id: i.id, label: ingredientPath(i) }))
      .sort((a, b) => a.label.localeCompare(b.label));
    if (!inKind.length) continue;

    html += `<optgroup label="${KIND_LABELS[kind] || capitalize(kind)}">`;
    for (const item of inKind) {
      const selected = item.id === selectedId ? " selected" : "";
      html += `<option value="${item.id}"${selected}>${esc(item.label)}</option>`;
    }
    html += `</optgroup>`;
  }
  return html;
}

// Walk up the ingredient tree to the top (e.g. Single malt scotch → Whiskey).
function topCategory(ingredient) {
  let current = state.ingredientsById[ingredient.id] || ingredient;
  while (current.parent_id && state.ingredientsById[current.parent_id]) {
    current = state.ingredientsById[current.parent_id];
  }
  return current;
}

function ingredientPath(ingredient) {
  const names = [ingredient.name];
  let current = ingredient;
  while (current.parent_id && state.ingredientsById[current.parent_id]) {
    current = state.ingredientsById[current.parent_id];
    names.unshift(current.name);
  }
  return names.join(" › ");
}

function bottleTitle(bottle) {
  return bottle.product.brand || bottle.product.ingredient.name;
}

// The grey line under a bottle's name, e.g. "Superior · White rum · 750 mL".
// (Skips the ingredient when it's already the title, like an unbranded Absinthe.)
function bottleDetails(bottle) {
  const p = bottle.product;
  const ingredient = p.brand ? p.ingredient.name : null;
  return [p.flavor, ingredient, bottle.size_ml && `${bottle.size_ml} mL`].filter(Boolean).join(" · ");
}

function kindRank(kind) {
  const i = KIND_ORDER.indexOf(kind);
  return i === -1 ? 99 : i;
}

// Make text safe to put inside HTML (so a brand like "<b>" can't break the page).
function esc(text) {
  return String(text ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]
  );
}

// True if two bits of text match, ignoring capitals (blank counts as blank).
function sameText(a, b) {
  return (a || "").toLowerCase() === (b || "").toLowerCase();
}

function capitalize(word) {
  return word.charAt(0).toUpperCase() + word.slice(1);
}

function todayISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function formatDate(iso) {
  return new Date(iso + "T00:00").toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

let toastTimer;
function toast(message) {
  const el = $("#toast");
  el.textContent = message;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (el.hidden = true), 2500);
}

function showError(error) {
  console.error(error);
  toast("Something went wrong: " + error.message);
}
