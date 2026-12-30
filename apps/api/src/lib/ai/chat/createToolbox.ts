import type { AiActionTool, AiSuggestedAction } from "@risu/shared/aiActions";
import type { EntryInput } from "@risu/shared/mealPlan";
import type { RecipeSummary } from "@risu/shared/recipe";
import type { AppContext } from "../../../context";
import type { AuthUser } from "../../auth/types";
import type { ChatToolName, ChatTools, ReadTool } from "../actions/chatTools";
import type { AiPart } from "../providers/provider";
import type { ChatAnswer } from "./chatPrompt";
import type { ChatInput } from "./readChatForm";
import { dateInZone } from "@risu/shared/calendarDate";
import { CodedHttpException } from "../../http/errors";
import { describeFailure } from "../../mcp/defineTool";
import { planFor } from "../../mealPlan/plans";
import { unsuitableWhenPlanned } from "../../mealPlan/unsuitable";
import { summariesFor } from "../../recipes/recipeView";
import { actionFacts } from "../actions/actionFacts";
import { readView } from "../actions/readViews";
import { createShortIds } from "../actions/shortIds";
import { toolInput } from "../actions/toolInput";
import { dataPart } from "../talk";
import { searchLibrary } from "./searchLibrary";

type Call = ChatAnswer["calls"][number];

const maxCalls = 10;

interface ToolboxOptions {
  tools: ChatTools;
  timezone: string;
  categoryNames: ReadonlyMap<string, string>;
}

/** What one message leads to: looks into the person's data, and changes to suggest */
export function createToolbox(ctx: AppContext, user: AuthUser, { tools, timezone, categoryNames }: ToolboxOptions) {
  const ids = createShortIds();
  const isRead = (tool: ChatToolName) => tools.get(tool)!.readOnly;

  const recipeLine = ({ id, title, totalTime, categoryIds, amountsTo, lastCookedAt }: RecipeSummary) => ({
    id: ids.shorten("r", id),
    title,
    minutes: Math.round(totalTime / 60),
    makes: amountsTo,
    categories: categoryIds.flatMap((category) => categoryNames.get(category) ?? []),
    lastCooked: lastCookedAt && dateInZone(new Date(lastCookedAt), timezone),
  });

  /** With real ids */
  function inputOf({ input }: Call): Record<string, unknown> {
    let given: unknown;
    try {
      given = JSON.parse(input || "{}");
    } catch {
      given = undefined;
    }
    if (typeof given !== "object" || given === null || Array.isArray(given)) {
      throw new CodedHttpException(400, "validation_failed", "input is not a JSON object");
    }
    return ids.expand({ ...given });
  }

  async function read(tool: ReadTool, call: Call): Promise<unknown> {
    const { structuredContent = {} } = await tools.get(tool)!.run(toolInput(tools, tool, inputOf(call)));
    return readView(tool, structuredContent, { ids, timezone });
  }

  function suggest(tool: AiActionTool, call: Call): AiSuggestedAction {
    const input = inputOf(call);
    const checked = toolInput(tools, tool, input);
    const facts = actionFacts(ctx, user.id, tool, checked);
    const plannedRecipe = tool === "add_meal_plan_entry" ? (checked as EntryInput).recipeId : undefined;
    return { input, facts, unsuitable: plannedRecipe ? unsuitableWhenPlanned(ctx, planFor(ctx, user.id), plannedRecipe) : [] };
  }

  /** The AI reads what went wrong, and can put it right or tell the person */
  const problemOf = (call: Call, error: unknown) => ({ ...call, error: describeFailure(error, ctx.log) });

  async function lookUp(search: ChatAnswer["search"], reads: Call[]): Promise<AiPart[]> {
    const found = search ? [dataPart("found_recipes", searchLibrary(ctx, user, search).map(recipeLine))] : [];
    const results = await Promise.all(reads.map(async (call) => {
      try {
        return { ...call, result: await read(call.tool as ReadTool, call) };
      } catch (error) {
        return problemOf(call, error);
      }
    }));
    return results.length > 0 ? [...found, dataPart("tool_results", results)] : found;
  }

  return {
    /** What came up earlier in the talk, so the AI can go on with it */
    memory({ recipeId, shownRecipeIds, actions }: Pick<ChatInput, "recipeId" | "shownRecipeIds" | "actions">): AiPart[] {
      if (recipeId) ids.name("current", recipeId);
      const recipes = summariesFor(ctx, user, shownRecipeIds);
      const shown = shownRecipeIds.flatMap((id) => recipes.get(id) ?? []);
      return [
        ...(shown.length > 0 ? [dataPart("shown_recipes", shown.map(recipeLine))] : []),
        ...(actions.length > 0 ? [dataPart("suggested_changes", actions.map(({ facts, isDone }) => ({ ...facts, isDone })))] : []),
      ];
    },

    slots: (slots: { id: string; name: string }[]) => slots.map(({ id, name }) => ({ id: ids.shorten("slot", id), name })),

    suggestsSomething: ({ calls }: ChatAnswer) => calls.some(({ tool }) => !isRead(tool)),

    /** `more` is what the AI asked for, or what it has to put right before anything is suggested */
    async use({ search, calls, recipe }: ChatAnswer, mayLook: boolean): Promise<{ actions: AiSuggestedAction[]; more: AiPart[] }> {
      if (calls.length > maxCalls) {
        return { actions: [], more: [dataPart("problems", [`At most ${maxCalls} calls at once`])] };
      }
      const looked = mayLook ? await lookUp(recipe ? null : search, calls.filter(({ tool }) => isRead(tool))) : [];
      if (looked.length > 0) {
        return { actions: [], more: looked };
      }
      const problems: unknown[] = [];
      const actions = calls.filter(({ tool }) => !isRead(tool)).flatMap((call) => {
        try {
          return suggest(call.tool as AiActionTool, call);
        } catch (error) {
          problems.push(problemOf(call, error));
          return [];
        }
      });
      return { actions, more: problems.length > 0 ? [dataPart("problems", problems)] : [] };
    },

    /** Recipes by short ids; the AI may also name one from the plan */
    recipes(shorts: string[]): RecipeSummary[] {
      const wanted = [...new Set(shorts)].flatMap((short) => ids.idOf(short) ?? []);
      const recipes = summariesFor(ctx, user, wanted);
      return wanted.flatMap((id) => recipes.get(id) ?? []);
    },
  };
}
