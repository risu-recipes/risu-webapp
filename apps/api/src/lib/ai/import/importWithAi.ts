import type { AiImportResult } from "@risu/shared/ai";
import type { AppContext } from "../../../context";
import type { AuthUser } from "../../auth/types";
import type { ReadPage, RecipeImporter } from "../../imports/fromLink/recipeImporter";
import type { AiPart } from "../providers/provider";
import type { AiRecipe } from "../recipe/aiRecipe";
import { listCategories } from "../../categories/categories";
import { coverOf } from "../../imports/fromLink/coverOf";
import { siteOf } from "../../imports/parsing/sourceLink";
import { pageText } from "../../imports/parsing/text";
import { appLocaleOf } from "../../instance/appLocale";
import { readSettings } from "../../instance/settings";
import { countedAsOne } from "../access";
import { fromAiRecipe } from "../recipe/aiRecipe";
import { importAnswerSchema, importSystemPrompt } from "./importPrompt";
import { linkIn } from "./linkIn";

/** Enough for a recipe below a long story */
const maxPageText = 60_000;

export interface AiImportInput {
  text: string;
  /** Photos and PDFs */
  files: AiPart[];
}

const wordsOf = (input: AiImportInput, link: string | undefined): AiPart[] => {
  const words = link ? input.text.replace(link, "").trim() : input.text;
  return words ? [{ type: "text", text: `The person writes:\n${words}` }] : [];
};

/** Nothing is saved. A link whose page has a readable recipe needs no AI and does not count */
export async function importWithAi(ctx: AppContext, importer: RecipeImporter, user: Pick<AuthUser, "id" | "locale">, input: AiImportInput, signal?: AbortSignal): Promise<AiImportResult> {
  const link = input.files.length === 0 ? linkIn(input.text) : undefined;
  let page: ReadPage | undefined;
  if (link) {
    page = await importer.read(link);
    if (page.recipe && link === input.text) {
      return { recipe: { ...page.recipe }, cover: await coverOf(importer, page.pictureUrl), estimated: [] };
    }
  }
  const categories = listCategories(ctx.db);
  const parts: AiPart[] = [
    ...input.files,
    ...(page ? [{ type: "text" as const, text: `<web_page>\n${pageText(page.html, maxPageText)}\n</web_page>` }] : []),
    ...wordsOf(input, link),
  ];
  const usable = (recipe: AiRecipe) => fromAiRecipe(recipe, categories, { page: page && { url: page.url, siteName: page.siteName ?? siteOf(page.url) } });
  const system = importSystemPrompt(appLocaleOf(user.locale, readSettings(ctx).defaultLanguage), categories);
  // Checked with the answer, so a recipe nobody could save does not count
  const schema = importAnswerSchema.refine(({ recipe }) => recipe === null || usable(recipe) !== null);
  const answer = await countedAsOne(ctx, user.id, signal, (ask) => ask({ system, messages: [{ role: "user", parts }] }, schema));
  const recipe = answer.recipe && usable(answer.recipe);
  if (!recipe) {
    return { recipe: null, reason: answer.problem.trim().slice(0, 500) };
  }
  return { recipe: { ...recipe }, cover: await coverOf(importer, page?.pictureUrl), estimated: [...new Set(answer.estimated)] };
}
