import type { AiActionTool } from "@risu/shared/aiActions";
import type { AppContext } from "../../../context";
import type { AuthUser } from "../../auth/types";
import type { Tool, ToolServer } from "../../mcp/defineTool";
import { apiKeyScopes, isAdminScope } from "@risu/shared/apiKey";
import { registerMealPlanTools } from "../../mcp/mealPlanTools";
import { registerRecipeTools } from "../../mcp/recipeTools";
import { registerShoppingTools } from "../../mcp/shoppingTools";

export type ReadTool = "get_shopping_list" | "get_meal_plan" | "list_cooking_history";
export type ChatToolName = ReadTool | AiActionTool;

/** The MCP tools the chat may use, and when. Their own descriptions also speak of tools it does not have */
export const chatToolHints: Record<ChatToolName, string> = {
  get_shopping_list: "Reads the shopping list. ownItems are what somebody wrote down, recipes come with their ingredients.",
  get_meal_plan: "Reads the planned meals of a range of dates, both included, at most 62 days.",
  list_cooking_history: "Reads what was cooked in a time range of at most 62 days. scope is me, or household for everyone in it.",
  add_shopping_items: "Puts items on the shopping list. amount is null without one (\"milk\").",
  update_shopping_item: "Changes one of the ownItems. Send only what changes.",
  set_shopping_items_checked: "Checks items off, or puts them back with checked false.",
  delete_shopping_item: "Takes one item off the list, also one of a recipe.",
  remove_recipe_from_shopping_list: "Takes a recipe and all its ingredients off the list. id is that of the recipe on the list.",
  add_recipe_to_shopping_list: "Puts the ingredients of a recipe on the list. amountMultiplier is 1 for what the recipe makes, 2 for double.",
  add_meal_plan_to_shopping_list: "Puts the ingredients of all recipes planned in a range of dates on the list.",
  add_meal_plan_entry: "Plans one meal: a recipe (recipeId), or a title when there is no recipe for it. It replaces what is planned there. servings is null for those of the recipe.",
  move_meal_plan_entry: "Moves a planned meal to another date or slot. What is planned there swaps places with it.",
  delete_meal_plan_entry: "Takes a planned meal out of the plan.",
  mark_cooked: "Notes that the person cooked a recipe. Leave out cookedAt for now.",
};

export const chatToolNames = Object.keys(chatToolHints) as [ChatToolName, ...ChatToolName[]];

/** Not shown on the card, so nobody could agree to them */
export const hiddenFields: ReadonlySet<string> = new Set(["ingredientIds", "serverKey", "note"]);
const hiddenOf: Partial<Record<ChatToolName, string>> = { add_meal_plan_to_shopping_list: "servings" };

export const isHiddenField = (tool: ChatToolName, field: string): boolean => hiddenFields.has(field) || hiddenOf[tool] === field;

export type ChatTools = ReadonlyMap<ChatToolName, Tool>;

const isChatTool = (name: string): name is ChatToolName => Object.hasOwn(chatToolHints, name);

/** They run as the signed-in person, with the same checks as over MCP */
export function chatToolsFor(ctx: AppContext, user: AuthUser): ChatTools {
  const tools = new Map<ChatToolName, Tool>();
  const server: ToolServer = {
    addTool: (tool) => {
      if (isChatTool(tool.name)) tools.set(tool.name, tool);
    },
  };
  const caller = { ctx, user, scopes: apiKeyScopes.filter((scope) => !isAdminScope(scope)) };
  registerShoppingTools(server, caller);
  registerMealPlanTools(server, caller);
  registerRecipeTools(server, caller);
  return tools;
}
