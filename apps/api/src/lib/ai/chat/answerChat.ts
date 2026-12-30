import type { AiChatAnswer } from "@risu/shared/ai";
import type { RecipeInput, RecipeSummary } from "@risu/shared/recipe";
import type { z } from "zod";
import type { AppContext } from "../../../context";
import type { AuthUser } from "../../auth/types";
import type { AiMessage, AiPart } from "../providers/provider";
import type { ChatInput } from "./readChatForm";
import { recipeInputSchema } from "@risu/shared/recipe";
import { listCategories } from "../../categories/categories";
import { appLocaleOf } from "../../instance/appLocale";
import { readSettings } from "../../instance/settings";
import { countedAsOne } from "../access";
import { fromAiRecipe } from "../recipe/aiRecipe";
import { changedRecipe, showRecipe } from "../recipe/changedRecipe";
import { chatAnswerSchema, chatSystemPrompt } from "./chatPrompt";
import { searchLibrary } from "./searchLibrary";

/** Looks into the person's recipes for one message */
const maxSearches = 2;
const maxFound = 5;
const maxTextLength = 5000;
/** Of the talk before the last message; older messages are left out */
const maxTalkLength = 60_000;

type Answer = z.output<typeof chatAnswerSchema>;

const textPart = (text: string): AiPart => ({ type: "text", text });

/** Titles and steps others wrote must not be able to end the tag */
const dataPart = (tag: string, data: unknown, after = ""): AiPart => textPart(`<${tag}>\n${JSON.stringify(data).replaceAll("</", "<\\/")}\n</${tag}>${after}`);

function toMessages({ messages, files }: ChatInput, shownRecipe: unknown): AiMessage[] {
  const last = messages.at(-1)!;
  let length = 0;
  const recent = messages.slice(0, -1).toReversed().filter(({ text }) => (length += text.length) <= maxTalkLength).toReversed();
  const start = recent.findIndex(({ role }) => role === "user");
  // Some models take only turns that start with the person and alternate, so one without words stays
  const before = (start < 0 ? [] : recent.slice(start)).map(({ role, text }) => ({ role, parts: [textPart(text || (role === "user" ? "(photo or file)" : "(recipe)"))] }));
  return [...before, { role: last.role, parts: [...files, ...(shownRecipe ? [dataPart("current_recipe", shownRecipe)] : []), ...(last.text ? [textPart(last.text)] : [])] }];
}

/** By short ids; the AI learns nothing about who a recipe belongs to */
function foundPart(found: Map<string, RecipeSummary>, categoryNames: Map<string, string>, isLast: boolean): AiPart {
  const list = [...found].map(([id, { title, totalTime, categoryIds }]) => ({ id, title, minutes: Math.round(totalTime / 60), categories: categoryIds.flatMap((category) => categoryNames.get(category) ?? []) }));
  return dataPart("found_recipes", list, isLast ? "\nAnswer now, without another search." : "");
}

/** Nothing is saved, neither the talk nor a recipe */
export async function answerChat(ctx: AppContext, user: Pick<AuthUser, "id" | "locale">, input: ChatInput, signal?: AbortSignal): Promise<AiChatAnswer> {
  const locale = appLocaleOf(user.locale, readSettings(ctx).defaultLanguage);
  const categories = listCategories(ctx.db);
  const shown = input.recipe && showRecipe(input.recipe, categories);
  const system = chatSystemPrompt(locale, categories);
  const messages = toMessages(input, shown?.recipe);

  const isNew = (answer: Answer) => answer.isNewRecipe || !input.recipe;
  const contentOf = (answer: Answer): RecipeInput | null => {
    if (!answer.recipe) {
      return null;
    }
    if (input.recipe && shown && !isNew(answer)) {
      return changedRecipe(input.recipe, shown, answer.recipe, categories);
    }
    const recipe = fromAiRecipe(answer.recipe, categories);
    return recipe && recipeInputSchema.parse({ language: locale, ...recipe, rating: null });
  };
  const found = new Map<string, RecipeSummary>();
  const saysSomething = ({ text, found: ids }: Answer) => text.trim() !== "" || ids.some((id) => found.has(id));
  // Checked with the answer, so a recipe nobody could save does not count
  const schemaFor = (maySearch: boolean) =>
    chatAnswerSchema.refine((answer) => (answer.recipe ? contentOf(answer) !== null : saysSomething(answer) || (maySearch && answer.search !== null)));

  const answer = await countedAsOne(ctx, user.id, signal, async (ask) => {
    const categoryNames = new Map(categories.map(({ id, name }) => [id, name]));
    let current = await ask({ system, messages }, schemaFor(true));
    for (let searches = 1; current.search && !current.recipe && searches <= maxSearches; searches++) {
      const known = new Set([...found.values()].map(({ id }) => id));
      searchLibrary(ctx, user, current.search).filter(({ id }) => !known.has(id)).forEach((recipe) => found.set(`r${found.size + 1}`, recipe));
      const last = messages.at(-1)!;
      const isLast = searches === maxSearches;
      const parts = [...last.parts, foundPart(found, categoryNames, isLast)];
      current = await ask({ system, messages: [...messages.slice(0, -1), { ...last, parts }] }, schemaFor(!isLast));
    }
    return current;
  });
  const content = contentOf(answer);
  return {
    text: answer.text.trim().slice(0, maxTextLength),
    recipe: content && { content, isNew: isNew(answer) },
    found: [...new Set(answer.found)].flatMap((id) => found.get(id) ?? []).slice(0, maxFound),
  };
}
