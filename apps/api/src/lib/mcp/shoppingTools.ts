import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { McpCaller } from "./defineTool";
import { addRecipeSchema, checkItemsSchema, manualItemPatchSchema, manualItemSchema, recipeServingsSchema, restoreSchema } from "@risu/shared/shopping";
import { z } from "zod";
import { addManualItems, addRecipe, checkItems, clearAll, clearChecked, deleteItem, editManualItem, getShoppingList, removeRecipe, restoreRemoved, setRecipeServings } from "../shopping/shoppingList";
import { defineTool, idInput, toolResult } from "./defineTool";

const addItemsInput = z.object({ items: z.array(manualItemSchema).min(1).max(50).describe("Items to add; amount and unit may be left out (\"milk\")") });

const itemId = idInput("The id of the item, as returned by get_shopping_list");
const groupId = idInput("The id of the recipe group on the list (recipes[].id from get_shopping_list), not the recipeId");
const patchFields = manualItemPatchSchema.shape;

const updateItemInput = z.object({
  id: itemId,
  name: patchFields.name.describe("The new name"),
  amount: patchFields.amount.describe("The new amount, null for no amount (\"to taste\")"),
  unit: patchFields.unit.describe("The new unit, empty for none"),
});

const removalNote = "Returns the list and `removed`, which restore_shopping_list takes to undo it.";

export function registerShoppingTools(server: McpServer, caller: McpCaller): void {
  const { ctx, user } = caller;

  defineTool(
    server,
    caller,
    "get_shopping_list",
    {
      title: "Get the shopping list",
      description: "Returns your shopping list (your household's while you are in one): recipe groups and manual items, each with an id, amount, unit and whether it is checked.",
      scope: "shopping_list:read",
      input: z.object({}),
      readOnly: true,
    },
    () => {
      const list = getShoppingList(ctx, user.id);
      return toolResult(`Shopping list with ${list.recipes.length} recipes and ${list.manual.length} manual items`, { ...list });
    }
  );

  defineTool(
    server,
    caller,
    "add_shopping_items",
    { title: "Add items to the shopping list", description: "Adds items you name yourself to the shopping list.", scope: "shopping_list:write", input: addItemsInput, readOnly: false },
    ({ items }) => {
      const list = addManualItems(ctx, user.id, items);
      return toolResult(`Added ${items.length} items`, { ...list });
    }
  );

  defineTool(
    server,
    caller,
    "add_recipe_to_shopping_list",
    {
      title: "Add a recipe to the shopping list",
      description: "Adds the ingredients of a recipe you can read to the shopping list. Adding all of it again replaces its earlier entry; with ingredientIds only those lines are added, to its entry when it has one. amountMultiplier scales the amounts (2 for double).",
      scope: "shopping_list:write",
      // The answer holds the recipe's title and ingredients
      alsoNeeds: ["recipes:read"],
      input: addRecipeSchema.extend({
        ingredientIds: addRecipeSchema.shape.ingredientIds.describe("Only these ingredient ids of the recipe (for example what is missing at home); every one must be a line of the recipe. All of them when left out"),
      }),
      readOnly: false,
      destructive: true,
    },
    (input) => {
      const list = addRecipe(ctx, user.id, input);
      return toolResult("Added the recipe to the shopping list", { ...list });
    }
  );

  defineTool(
    server,
    caller,
    "set_shopping_items_checked",
    {
      title: "Check or uncheck shopping list items",
      description: "Ticks off (checked true) or un-ticks (checked false) items of the shopping list by their ids from get_shopping_list.",
      scope: "shopping_list:write",
      input: checkItemsSchema,
      readOnly: false,
    },
    ({ ids, checked }) => {
      const { list, result: found } = checkItems(ctx, user.id, ids, checked);
      const missing = found < ids.length ? `, ${ids.length - found} not found` : "";
      return toolResult(`${checked ? "Checked" : "Unchecked"} ${found} items${missing}`, { ...list });
    }
  );

  defineTool(
    server,
    caller,
    "update_shopping_item",
    {
      title: "Edit a shopping list item",
      description: "Changes the name, amount or unit of an item you added yourself (one of the manual items); send only the fields to change. Items of a recipe cannot be edited.",
      scope: "shopping_list:write",
      input: updateItemInput,
      readOnly: false,
    },
    ({ id, ...fields }) => {
      const list = editManualItem(ctx, user.id, id, manualItemPatchSchema.parse(fields));
      return toolResult("Updated the item", { ...list });
    }
  );

  defineTool(
    server,
    caller,
    "delete_shopping_item",
    {
      title: "Delete a shopping list item",
      description: `Deletes one item, manual or of a recipe. Deleting the last item of a recipe takes the recipe off the list too. ${removalNote}`,
      scope: "shopping_list:write",
      input: z.object({ id: itemId }),
      readOnly: false,
      destructive: true,
    },
    ({ id }) => {
      const removal = deleteItem(ctx, user.id, id);
      return toolResult("Deleted the item", { ...removal });
    }
  );

  defineTool(
    server,
    caller,
    "update_shopping_list_recipe",
    {
      title: "Change the servings of a recipe on the shopping list",
      description: "Scales the amounts of a recipe group on the shopping list. amountMultiplier 1 is what the recipe is written for (amountsTo), 2 doubles it, 0.5 halves it.",
      scope: "shopping_list:write",
      input: z.object({ id: groupId, amountMultiplier: recipeServingsSchema.shape.amountMultiplier.describe("The factor for the recipe's amounts, like 2 for double") }),
      readOnly: false,
    },
    ({ id, amountMultiplier }) => {
      const list = setRecipeServings(ctx, user.id, id, amountMultiplier);
      return toolResult(`Set the recipe to ${amountMultiplier} times its amounts`, { ...list });
    }
  );

  defineTool(
    server,
    caller,
    "remove_recipe_from_shopping_list",
    {
      title: "Remove a recipe from the shopping list",
      description: `Takes a recipe group and all its items off the shopping list. ${removalNote}`,
      scope: "shopping_list:write",
      input: z.object({ id: groupId }),
      readOnly: false,
      destructive: true,
    },
    ({ id }) => {
      const removal = removeRecipe(ctx, user.id, id);
      return toolResult("Removed the recipe from the shopping list", { ...removal });
    }
  );

  defineTool(
    server,
    caller,
    "clear_checked_items",
    {
      title: "Clear the checked items",
      description: `Deletes every checked item from the shopping list; a recipe left without open items goes with them. ${removalNote}`,
      scope: "shopping_list:write",
      input: z.object({}),
      readOnly: false,
      destructive: true,
    },
    () => {
      const removal = clearChecked(ctx, user.id);
      return toolResult(`Cleared ${removal.removed.recipes.length} recipes and ${removal.removed.items.length} other items`, { ...removal });
    }
  );

  defineTool(
    server,
    caller,
    "clear_shopping_list",
    {
      title: "Clear the shopping list",
      description: `Empties the whole shopping list: every recipe and every item, checked or not. ${removalNote}`,
      scope: "shopping_list:write",
      input: z.object({}),
      readOnly: false,
      destructive: true,
    },
    () => {
      const removal = clearAll(ctx, user.id);
      return toolResult(`Cleared ${removal.removed.recipes.length} recipes and ${removal.removed.items.length} other items`, { ...removal });
    }
  );

  defineTool(
    server,
    caller,
    "restore_shopping_list",
    {
      title: "Undo a removal from the shopping list",
      description:
        "Puts back what delete_shopping_item, remove_recipe_from_shopping_list, clear_checked_items or clear_shopping_list removed, with the same ids and checked states. " +
        "Pass their `removed` unchanged. What is already back is skipped, so a second call changes nothing; an item whose recipe is no longer on the list, " +
        "and a recipe that was added to the list again meanwhile, are left out.",
      scope: "shopping_list:write",
      input: z.object({ removed: restoreSchema.shape.removed.describe("The `removed` object exactly as a removal tool returned it") }),
      readOnly: false,
    },
    ({ removed }) => {
      const list = restoreRemoved(ctx, user.id, removed);
      return toolResult("Restored what was removed", { ...list });
    }
  );
}
