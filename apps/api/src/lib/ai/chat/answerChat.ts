import type { AiChatAnswer } from "@risu/shared/ai";
import type { AiSuggestedAction } from "@risu/shared/aiActions";
import type { RecipeInput } from "@risu/shared/recipe";
import type { AppContext } from "../../../context";
import type { AuthUser } from "../../auth/types";
import type { AiMessage, AiPart } from "../providers/provider";
import type { ChatAnswer } from "./chatPrompt";
import type { ChatInput } from "./readChatForm";
import { isoInZone } from "@risu/shared/calendarDate";
import { recipeInputSchema } from "@risu/shared/recipe";
import { listCategories } from "../../categories/categories";
import { appLocaleOf } from "../../instance/appLocale";
import { readSettings } from "../../instance/settings";
import { planFor, slotsOf, timezoneOf } from "../../mealPlan/plans";
import { countedAsOne } from "../access";
import { chatToolsFor } from "../actions/chatTools";
import { AiError } from "../aiError";
import { fromAiRecipe } from "../recipe/aiRecipe";
import { changedRecipe, showRecipe } from "../recipe/changedRecipe";
import { dataPart, textPart, turnsBefore } from "../talk";
import { chatAnswerSchema, chatSystemPrompt } from "./chatPrompt";
import { createToolbox } from "./createToolbox";

/** Looks into the person's data for one message, or tries to put a suggestion right */
const maxLooks = 2;
const maxFound = 5;
const maxTextLength = 5000;

const answerNow = textPart("Answer now. You cannot look anything up again.");

const weekdayOf = (instant: Date, timeZone: string) => instant.toLocaleDateString("en-US", { weekday: "long", timeZone });

/** Nothing is saved: not the talk, no recipe and no change */
export async function answerChat(ctx: AppContext, user: AuthUser, input: ChatInput, signal?: AbortSignal): Promise<AiChatAnswer> {
  const locale = appLocaleOf(user.locale, readSettings(ctx).defaultLanguage);
  const categories = listCategories(ctx.db);
  const shown = input.recipe && showRecipe(input.recipe, categories);
  const plan = planFor(ctx, user.id);
  const timezone = timezoneOf(ctx, plan);
  const tools = chatToolsFor(ctx, user);
  const toolbox = createToolbox(ctx, user, { tools, timezone, categoryNames: new Map(categories.map(({ id, name }) => [id, name])) });
  const now = new Date();
  const system = chatSystemPrompt({ locale, categories, tools, slots: toolbox.slots(slotsOf(ctx.db, plan.id)), now: isoInZone(now, timezone), weekday: weekdayOf(now, timezone) });

  const last = input.messages.at(-1)!;
  const before: AiMessage[] = turnsBefore(input.messages, { user: "(photo or file)", assistant: "(card)" });
  const idNote = input.recipeId ? "\nThe tools take it with the id current, as it was last saved." : "\nIt is not saved, so the tools cannot take it.";
  const parts: AiPart[] = [
    ...input.files,
    ...toolbox.memory(input),
    ...(shown ? [dataPart("current_recipe", shown.recipe, idNote)] : []),
    ...(last.text ? [textPart(last.text)] : []),
  ];

  const isNew = (answer: ChatAnswer) => answer.isNewRecipe || !input.recipe;
  const contentOf = (answer: ChatAnswer): RecipeInput | null => {
    if (!answer.recipe) {
      return null;
    }
    if (input.recipe && shown && !isNew(answer)) {
      return changedRecipe(input.recipe, shown, answer.recipe, categories);
    }
    const recipe = fromAiRecipe(answer.recipe, categories);
    return recipe && recipeInputSchema.parse({ language: locale, ...recipe, rating: null });
  };
  // Checked with the answer, so a recipe nobody could save does not count
  const schemaFor = (mayLook: boolean) =>
    chatAnswerSchema.refine((answer) => {
      if (answer.recipe) return contentOf(answer) !== null;
      return answer.text.trim() !== "" || toolbox.suggestsSomething(answer) || toolbox.recipes(answer.found).length > 0 || (mayLook && (answer.search !== null || answer.calls.length > 0));
    });

  const { answer, actions } = await countedAsOne(ctx, user.id, signal, async (ask): Promise<{ answer: ChatAnswer; actions: AiSuggestedAction[] }> => {
    for (let looks = 0; ; looks++) {
      const isLast = looks === maxLooks;
      const answer = await ask({ system, messages: [...before, { role: "user", parts: isLast ? [...parts, answerNow] : parts }] }, schemaFor(!isLast));
      const { actions, more } = await toolbox.use(answer, !isLast);
      if (more.length === 0) return { answer, actions };
      // Its words speak of changes that are not possible
      if (isLast) throw new AiError("ai_failed");
      parts.push(...more);
    }
  });
  const content = contentOf(answer);
  return {
    text: answer.text.trim().slice(0, maxTextLength),
    recipe: content && { content, isNew: isNew(answer) },
    found: toolbox.recipes(answer.found).slice(0, maxFound),
    actions,
  };
}
