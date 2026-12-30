import type { AiAction, AiActionFacts, AiActionItem, AiActionPlace } from "@risu/shared/aiActions";
import type ai from "@/i18n/locales/en/ai";
import { i18n } from "@/i18n/i18n";
import { slotLabel } from "@/pages/mealPlan/utils/planEntries";
import { groupServingsText } from "@/pages/shoppingList/utils/amountText";
import { manualItemText } from "@/pages/shoppingList/utils/manualItemText";
import { fullDayLabel, rangeLabel } from "@/utils/dates/dayLabels";
import { localDay } from "@/utils/dates/localDay";
import { formatNumber } from "@/utils/numberUtils";

export interface ActionText {
  title: string;
  /** What it is about, one per line */
  lines: string[];
  /** When, where and how much, joined with dots */
  details?: string;
  /** What is lost or moves away */
  warning?: string;
  confirm: string;
  /** Instead of the button afterwards */
  done: string;
}

const t = (key: keyof (typeof ai)["chat"]["actions"], options: Record<string, unknown> = {}) => i18n.t(`ai:chat.actions.${key}`, options);
const servingsText = (count: number) => i18n.t("recipe:print.servings", { count, value: formatNumber(count) });
/** With the year unless it is this one, as the AI may have meant another */
const dayText = (date: string) => fullDayLabel(date, localDay());
const placeText = ({ date, slot }: AiActionPlace) => `${dayText(date)}, ${slotLabel(slot)}`;
const itemText = (item: AiActionItem) => manualItemText(item);

/** From what the server says the change does, never from the words of the AI */
export function actionText(facts: AiActionFacts): ActionText {
  switch (facts.tool) {
    case "add_shopping_items":
      return { title: t("toList"), lines: facts.items.map(itemText), confirm: t("add"), done: t("onList") };
    case "update_shopping_item":
      return { title: t("changeItem"), lines: [itemText(facts.after)], warning: t("insteadOf", { item: itemText(facts.before) }), confirm: t("change"), done: t("itemChanged") };
    case "set_shopping_items_checked":
      return facts.checked
        ? { title: t("check"), lines: facts.items.map(itemText), confirm: t("check"), done: t("checked") }
        : { title: t("uncheck"), lines: facts.items.map(itemText), confirm: t("uncheck"), done: t("unchecked") };
    case "delete_shopping_item":
      return { title: t("offList"), lines: [itemText(facts.item)], confirm: t("remove"), done: t("removedFromList") };
    case "remove_recipe_from_shopping_list":
      return { title: t("offList"), lines: [facts.title], details: t("allIngredients"), confirm: t("remove"), done: t("removedFromList") };
    case "add_recipe_to_shopping_list":
      return {
        title: t("ingredientsToList"),
        lines: [facts.title],
        details: groupServingsText({ amountsTo: facts.makes, amountMultiplier: facts.amountMultiplier }),
        warning: facts.isOnList ? t("replacesOnList") : undefined,
        confirm: t("add"),
        done: t("onList"),
      };
    case "add_meal_plan_to_shopping_list":
      return {
        title: t("ingredientsToList"),
        lines: facts.recipes.map(({ title, makes, amountMultiplier }) => `${title} · ${groupServingsText({ amountsTo: makes, amountMultiplier })}`),
        details: facts.from === facts.to ? dayText(facts.from) : rangeLabel(facts.from, facts.to, localDay()),
        confirm: t("add"),
        done: t("onList"),
      };
    case "add_meal_plan_entry":
      return {
        title: t("toPlan"),
        lines: [facts.title],
        details: [placeText(facts.to), facts.servings !== null && servingsText(facts.servings)].filter(Boolean).join(" · "),
        warning: facts.replaces !== null ? t("replaces", { title: facts.replaces }) : undefined,
        confirm: t("add"),
        done: t("inPlan"),
      };
    case "move_meal_plan_entry":
      return {
        title: t("moveInPlan"),
        lines: [facts.title],
        details: t("fromTo", { from: placeText(facts.from), to: placeText(facts.to) }),
        warning: facts.swapsWith !== null ? t("swapsWith", { title: facts.swapsWith }) : undefined,
        confirm: t("move"),
        done: t("moved"),
      };
    case "delete_meal_plan_entry":
      return { title: t("offPlan"), lines: [facts.title], details: placeText(facts.from), confirm: t("remove"), done: t("removedFromPlan") };
    case "mark_cooked":
      return { title: t("markCooked"), lines: [facts.title], details: facts.cookedAt === null ? t("now") : dayText(localDay(new Date(facts.cookedAt))), confirm: t("markCooked"), done: t("cooked") };
  }
}

/** Where the person sees what changed */
export function actionTarget({ facts: { tool }, input }: AiAction): { path: string; label: string } {
  if (tool === "mark_cooked") return { path: `/recipe/${String(input.id)}`, label: i18n.t("ai:chat.openRecipe") };
  if (tool === "add_meal_plan_entry" || tool === "move_meal_plan_entry" || tool === "delete_meal_plan_entry") return { path: "/meal-plan", label: i18n.t("ai:chat.plan.open") };
  return { path: "/shopping-list", label: t("openList") };
}
