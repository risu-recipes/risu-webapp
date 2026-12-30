import type { Ingredient, RecipeDraft, Step } from "@/models/recipe";
import { i18n } from "@/i18n/i18n";
import { formatNumber } from "../numberUtils";
import { formatIngredientAmount } from "../recipeUtils/ingredientAmount";
import { difficultyLabel, formatDuration } from "../recipeUtils/recipeFacts";

/** Without `from` something new, without `to` something gone */
export interface Change {
  id: string;
  from?: string;
  to?: string;
}

export interface ChangeGroup {
  id: string;
  title: string;
  changes: Change[];
}

const ingredientsOf = (recipe: RecipeDraft) => recipe.ingredientCategories.flatMap(({ ingredients }) => ingredients);
const stepsOf = (recipe: RecipeDraft) => recipe.stepCategories.flatMap(({ steps }) => steps);

function ingredientText(ingredient: Ingredient): string {
  const { name, info, amount } = ingredient;
  const text = amount ? `${formatIngredientAmount(ingredient, 1)} ${name}` : name;
  return info ? `${text}, ${info}` : text;
}

const sentencesOf = (text: string) => text.split(/(?<=[.!?])\s+/);

/** Only the sentences that differ, as steps can be long */
export function changedSentences(before: string, after: string): Pick<Change, "from" | "to"> {
  const [from, to] = [sentencesOf(before), sentencesOf(after)];
  while (from.length > 0 && from[0] === to[0]) {
    from.shift();
    to.shift();
  }
  while (from.length > 0 && from.at(-1) === to.at(-1)) {
    from.pop();
    to.pop();
  }
  return { from: from.join(" ") || undefined, to: to.join(" ") || undefined };
}

function detailChanges(before: RecipeDraft, after: RecipeDraft): Change[] {
  const { t } = i18n;
  const minutes = (seconds: number) => (seconds > 0 ? formatDuration(seconds) : "");
  const makes = ({ amountsTo: { amount, unit } }: RecipeDraft) => (amount > 0 ? `${formatNumber(amount)} ${unit}`.trim() : "");
  const groups = (names: { name: string }[]) => names.map(({ name }) => name).filter(Boolean).join(", ");
  const labelled = (label: string, value: string) => value && `${label}: ${value}`;
  const texts: Record<string, (recipe: RecipeDraft) => string> = {
    title: ({ title }) => title,
    description: ({ description }) => description,
    makes: (recipe) => labelled(t("ai:chat.changes.makes"), makes(recipe)),
    prepTime: ({ prepTime }) => labelled(t("ai:chat.changes.prepTime"), minutes(prepTime)),
    cookingTime: ({ cookingTime }) => labelled(t("ai:chat.changes.cookingTime"), minutes(cookingTime)),
    difficulty: ({ difficulty }) => (difficulty > 0 ? difficultyLabel(difficulty) : ""),
    ingredientGroups: ({ ingredientCategories }) => labelled(t("ai:chat.changes.groups"), groups(ingredientCategories)),
    stepGroups: ({ stepCategories }) => labelled(t("ai:chat.changes.groups"), groups(stepCategories)),
    note: ({ note }) => labelled(t("ai:chat.changes.note"), note),
  };
  const changes = Object.entries(texts).map(([id, textOf]) => ({ id, from: textOf(before) || undefined, to: textOf(after) || undefined })).filter(({ from, to }) => from !== to);
  const hasOtherCategories = before.categoryIds.toSorted().join() !== after.categoryIds.toSorted().join();
  return hasOtherCategories ? [...changes, { id: "categories", to: t("ai:chat.changes.categories") }] : changes;
}

function ingredientChanges(before: RecipeDraft, after: RecipeDraft): Change[] {
  const old = ingredientsOf(before);
  const now = ingredientsOf(after);
  const oldIds = new Set(old.map(({ id }) => id));
  const byId = new Map(now.map((ingredient) => [ingredient.id, ingredient]));
  const kept = old.map((ingredient) => {
    const next = byId.get(ingredient.id);
    return { id: ingredient.id, from: ingredientText(ingredient), to: next && ingredientText(next) };
  });
  const added = now.filter(({ id }) => !oldIds.has(id)).map((ingredient) => ({ id: ingredient.id, to: ingredientText(ingredient) }));
  return [...kept.filter(({ from, to }) => from !== to), ...added];
}

function stepChanges(before: RecipeDraft, after: RecipeDraft): ChangeGroup[] {
  const { t } = i18n;
  const old = stepsOf(before);
  const now = stepsOf(after);
  const byId = new Map<string, Step>(old.map((step) => [step.id, step]));
  const nowIds = new Set(now.map(({ id }) => id));
  const groups = now.flatMap((step, index): ChangeGroup[] => {
    const previous = byId.get(step.id);
    if (previous?.text === step.text) return [];
    const change = previous ? changedSentences(previous.text, step.text) : { to: step.text };
    return [{ id: step.id, title: t("ai:chat.changes.step", { number: index + 1 }), changes: [{ id: step.id, ...change }] }];
  });
  const removed = old.filter(({ id }) => !nowIds.has(id)).map(({ id, text }) => ({ id, from: text }));
  const keptIds = old.filter(({ id }) => nowIds.has(id)).map(({ id }) => id);
  const isMoved = now.filter(({ id }) => byId.has(id)).some(({ id }, index) => id !== keptIds[index]);
  return [
    ...groups,
    ...(removed.length > 0 ? [{ id: "removed", title: t("ai:chat.changes.removedSteps"), changes: removed }] : []),
    ...(isMoved ? [{ id: "order", title: t("ai:chat.changes.steps"), changes: [{ id: "order", to: t("ai:chat.changes.newOrder") }] }] : []),
  ];
}

/** What a person has to see before saving over a recipe */
export function recipeChanges(before: RecipeDraft, after: RecipeDraft): ChangeGroup[] {
  const { t } = i18n;
  return [
    { id: "details", title: t("ai:chat.changes.details"), changes: detailChanges(before, after) },
    { id: "ingredients", title: t("ai:chat.changes.ingredients"), changes: ingredientChanges(before, after) },
    ...stepChanges(before, after),
  ].filter(({ changes }) => changes.length > 0);
}
