import type { Ingredient, RecipeDraft, Step } from "@/models/recipe";
import { i18n } from "@/i18n/i18n";
import { languageName } from "../languageName";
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

const ingredientScales = ({ scales = true }: Ingredient) => scales;

type Group = { id: string }[];

/** Also when something moved between groups. New, gone and renamed ones are listed by themselves */
function isRearranged(before: Group[], after: Group[]): boolean {
  const arrangement = (groups: Group[], others: Group[]) => {
    const known = new Set(others.flat().map(({ id }) => id));
    return JSON.stringify(groups.map((group) => group.flatMap(({ id }) => (known.has(id) ? id : []))).filter((ids) => ids.length > 0));
  };
  return arrangement(before, after) !== arrangement(after, before);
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
  // Other line breaks between the same sentences
  if (from.length === 0 && to.length === 0) return { from: before, to: after };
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
    language: ({ language }) => labelled(t("ai:chat.changes.language"), languageName(language)),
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
    // Named only where it differs
    const textOf = (one: Ingredient) => (next && ingredientScales(ingredient) !== ingredientScales(next) && !ingredientScales(one) ? `${ingredientText(one)} (${i18n.t("ai:chat.changes.fixedAmount")})` : ingredientText(one));
    return { id: ingredient.id, from: textOf(ingredient), to: next && textOf(next) };
  });
  const added = now.filter(({ id }) => !oldIds.has(id)).map((ingredient) => ({ id: ingredient.id, to: ingredientText(ingredient) }));
  const isMoved = isRearranged(before.ingredientCategories.map(({ ingredients }) => ingredients), after.ingredientCategories.map(({ ingredients }) => ingredients));
  return [...kept.filter(({ from, to }) => from !== to), ...added, ...(isMoved ? [{ id: "order", to: i18n.t("ai:chat.changes.newOrder") }] : [])];
}

/** Only ingredients in both recipes, as new and gone ones are listed already */
function usedIngredients(before: RecipeDraft, after: RecipeDraft) {
  const oldIds = new Set(ingredientsOf(before).map(({ id }) => id));
  const shared = ingredientsOf(after).filter(({ id }) => oldIds.has(id));
  return ({ ingredientRefs }: Step): string => {
    const names = shared.filter(({ id }) => ingredientRefs.includes(id)).map(({ name }) => name).join(", ");
    return names && i18n.t("ai:chat.changes.uses", { names });
  };
}

function stepChanges(before: RecipeDraft, after: RecipeDraft): ChangeGroup[] {
  const { t } = i18n;
  const old = stepsOf(before);
  const now = stepsOf(after);
  const byId = new Map<string, Step>(old.map((step) => [step.id, step]));
  const nowIds = new Set(now.map(({ id }) => id));
  const usesOf = usedIngredients(before, after);
  const groups = now.map((step, index): ChangeGroup => {
    const previous = byId.get(step.id);
    const text = previous ? changedSentences(previous.text, step.text) : { to: step.text };
    const uses = previous && { from: usesOf(previous), to: usesOf(step) };
    const changes = [
      ...(previous?.text === step.text ? [] : [{ id: "text", ...text }]),
      ...(uses && uses.from !== uses.to ? [{ id: "uses", from: uses.from || undefined, to: uses.to || undefined }] : []),
    ];
    return { id: step.id, title: t("ai:chat.changes.step", { number: index + 1 }), changes };
  });
  const removed = old.filter(({ id }) => !nowIds.has(id)).map(({ id, text }) => ({ id, from: text }));
  const isMoved = isRearranged(before.stepCategories.map(({ steps }) => steps), after.stepCategories.map(({ steps }) => steps));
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
