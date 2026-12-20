// =====================================================================
// Booze on Hand: the Categories editor (the "Categories" button on the
// Bottles tab). Categories are rows in the ingredients table.
//
// Uses db, $, state, esc, toast, showError, ingredientPath,
// loadEverything and KIND_ORDER from app.js.
//
//   1. The category tree
//   2. Editing one category
//   3. Merge and delete
// =====================================================================


// ---------------------------------------------------------------------
// 1. THE CATEGORY TREE
// ---------------------------------------------------------------------

$("#categories-button").addEventListener("click", () => {
  drawCategoryTree();
  $("#cat-dialog").showModal();
});
$("#cat-close").addEventListener("click", () => $("#cat-dialog").close());

// How much uses each category: bottles on hand, recipes, sub-categories.
function categoryUsage(id) {
  return {
    bottles: state.bottles.filter((b) => b.product.ingredient_id === id && b.fill_level > 0).length,
    products: new Set(state.bottles.filter((b) => b.product.ingredient_id === id).map((b) => b.product_id)).size,
    recipes: state.recipes.filter((r) => r.items.some((item) => item.ingredient_id === id)).length,
    shopping: state.shopping.filter((s) => s.ingredient_id === id).length,
    children: state.ingredients.filter((i) => i.parent_id === id).length,
  };
}

function drawCategoryTree() {
  // Walk the tree from the top: kinds in order, then names A to Z.
  const childrenOf = (parentId) =>
    state.ingredients
      .filter((i) => (i.parent_id ?? null) === parentId)
      .sort((a, b) => kindRank(a.kind) - kindRank(b.kind) || a.name.localeCompare(b.name));

  const rows = [];
  const walk = (parentId, depth) => {
    for (const ing of childrenOf(parentId)) {
      rows.push({ ing, depth });
      walk(ing.id, depth + 1);
    }
  };
  walk(null, 0);

  $("#cat-tree").innerHTML = rows
    .map(({ ing, depth }) => {
      const use = categoryUsage(ing.id);
      const uses = [
        use.bottles && `${use.bottles} 🍾`,
        use.recipes && `${use.recipes} 🍸`,
      ].filter(Boolean).join(" · ");
      return `
        <li>
          <button type="button" data-id="${ing.id}" style="padding-left:${4 + depth * 20}px">
            <span class="${depth === 0 ? "top" : ""}">${esc(ing.name)}${ing.is_tracked ? "" : ` <span class="tag">mixer</span>`}</span>
            <span class="uses">${uses}</span>
          </button>
        </li>`;
    })
    .join("");
}

$("#cat-tree").addEventListener("click", (event) => {
  const row = event.target.closest("button[data-id]");
  if (row) openCategory(Number(row.dataset.id));
});

$("#cat-new").addEventListener("click", () => openCategory(null));


// ---------------------------------------------------------------------
// 2. EDITING ONE CATEGORY
// ---------------------------------------------------------------------

let editingCategoryId = null;   // null when creating a new one

// Every category under this one (children, grandchildren…).
function descendantIds(id) {
  const ids = [];
  for (const child of state.ingredients.filter((i) => i.parent_id === id)) {
    ids.push(child.id, ...descendantIds(child.id));
  }
  return ids;
}

// <option>s for "Belongs under" and "Merge into". A category can't go
// under itself or under one of its own sub-categories.
function categoryOptions(excludeId, { allowNone }) {
  const blocked = new Set(excludeId ? [excludeId, ...descendantIds(excludeId)] : []);
  const choices = state.ingredients
    .filter((i) => !blocked.has(i.id))
    .map((i) => ({ id: i.id, label: ingredientPath(i) }))
    .sort((a, b) => a.label.localeCompare(b.label));
  const first = allowNone ? `<option value="">(Top level, no parent)</option>` : `<option value="">Choose…</option>`;
  return first + choices.map((c) => `<option value="${c.id}">${esc(c.label)}</option>`).join("");
}

function openCategory(id) {
  editingCategoryId = id;
  const ing = id ? state.ingredientsById[id] : null;

  $("#ce-heading").textContent = ing ? `Edit ${ing.name}` : "New category";
  $("#ce-name").value = ing?.name || "";
  $("#ce-parent").innerHTML = categoryOptions(id, { allowNone: true });
  $("#ce-parent").value = ing?.parent_id ?? "";
  $("#ce-kind").value = ing?.kind || "spirit";
  $("#ce-existing").hidden = !ing;

  if (ing) {
    const use = categoryUsage(id);
    $("#ce-usage").textContent =
      `Used by ${use.products} product(s), ${use.recipes} recipe(s), ` +
      `${use.shopping} shopping item(s), and has ${use.children} sub-category(ies).`;
    $("#ce-merge-target").innerHTML = categoryOptions(id, { allowNone: false });
  } else {
    $("#ce-usage").textContent = "";
  }

  $("#cat-edit-dialog").showModal();
}

$("#ce-close").addEventListener("click", () => $("#cat-edit-dialog").close());

// Picking a parent copies its kind, since a category is usually the same
// kind as the one it sits under (you can still change it after).
$("#ce-parent").addEventListener("change", () => {
  const parent = state.ingredientsById[Number($("#ce-parent").value)];
  if (parent) $("#ce-kind").value = parent.kind;
});

$("#cat-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const kind = $("#ce-kind").value;
  const fields = {
    name: $("#ce-name").value.trim(),
    parent_id: Number($("#ce-parent").value) || null,
    kind,
    is_tracked: kind !== "mixer",   // mixers never show in the inventory
  };
  if (!fields.name) return;

  if (editingCategoryId) {
    const old = state.ingredientsById[editingCategoryId];
    const { error } = await db.from("ingredients").update(fields).eq("id", editingCategoryId);
    if (error) return showError(friendlyError(error));

    // If the kind changed, bring the sub-categories along so they match.
    const below = descendantIds(editingCategoryId);
    if (kind !== old.kind && below.length) {
      const { error: kidsError } = await db
        .from("ingredients")
        .update({ kind, is_tracked: fields.is_tracked })
        .in("id", below);
      if (kidsError) return showError(kidsError);
    }
  } else {
    const { error } = await db.from("ingredients").insert(fields);
    if (error) return showError(friendlyError(error));
  }

  $("#cat-edit-dialog").close();
  toast("Category saved");
  await refreshAfterCategoryChange();
});


// ---------------------------------------------------------------------
// 3. MERGE AND DELETE
// ---------------------------------------------------------------------

$("#ce-merge").addEventListener("click", async () => {
  const from = state.ingredientsById[editingCategoryId];
  const into = state.ingredientsById[Number($("#ce-merge-target").value)];
  if (!into) return toast("Pick a category to merge into");
  if (!confirm(`Merge ${from.name} into ${into.name}? ${from.name} will be deleted.`)) return;

  // merge_ingredient is a database function (see the migration file
  // ..._merge_ingredient_function.sql). rpc() is how you call one.
  const { error } = await db.rpc("merge_ingredient", { from_id: from.id, into_id: into.id });
  if (error) return showError(error);

  $("#cat-edit-dialog").close();
  toast(`Merged ${from.name} into ${into.name}`);
  await refreshAfterCategoryChange();
});

$("#ce-delete").addEventListener("click", async () => {
  const ing = state.ingredientsById[editingCategoryId];
  const use = categoryUsage(ing.id);
  if (use.products || use.recipes || use.shopping || use.children) {
    return toast(`${ing.name} is still in use. Merge it into another category instead.`);
  }
  if (!confirm(`Delete ${ing.name}?`)) return;

  const { error } = await db.from("ingredients").delete().eq("id", ing.id);
  if (error) return showError(friendlyError(error));

  $("#cat-edit-dialog").close();
  toast(`Deleted ${ing.name}`);
  await refreshAfterCategoryChange();
});

// Reload everything (bottles, recipes and the shopping list all show
// category names), then redraw the tree if it's still open.
async function refreshAfterCategoryChange() {
  await loadEverything();
  if ($("#cat-dialog").open) drawCategoryTree();
}

// Turn the database's wording into something friendlier.
function friendlyError(error) {
  if (error.code === "23505") return { message: "There's already a category with that name." };
  if (error.code === "23503") return { message: "That category is still in use. Merge it instead." };
  return error;
}
