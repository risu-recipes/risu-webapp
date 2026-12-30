import type { AiPlanAnswer, AiPlanInput, AiPlanMeal } from "@risu/shared/ai";
import type { DiscoverRecipe } from "@risu/shared/community";
import type { AddMealsInput, MealPlanSlot } from "@risu/shared/mealPlan";
import type { AiMessage, ChatMessage } from "./aiChat";
import { aiChatMessages } from "@risu/shared/ai";
import { isCommunityRecipe } from "@risu/shared/community";
import { generateId } from "../idUtils";

/** Which meals to fill, and how */
export interface PlanRequest {
  options: Omit<AiPlanInput, "messages" | "current">;
  /** All of the plan, to name them later */
  slots: MealPlanSlot[];
}

export interface SuggestedMeal extends AiPlanMeal {
  /** Index in `options` */
  chosen: number;
}

export interface SuggestedPlan {
  slots: MealPlanSlot[];
  meals: SuggestedMeal[];
  unfilled: number;
  isAdded?: boolean;
}

export const recipeOf = ({ options, chosen }: SuggestedMeal): DiscoverRecipe => options[chosen];

const recipeIds = (recipe: DiscoverRecipe) => ({ recipeId: recipe.id, ...(isCommunityRecipe(recipe) ? { serverKey: recipe.server.key } : {}) });
const placeOf = ({ date, slotId }: SuggestedMeal) => ({ date, slotId });

export function isPlanRequest(value: unknown): value is PlanRequest {
  const request = value as Partial<PlanRequest> | null;
  return Array.isArray(request?.slots) && Array.isArray(request.options?.slotIds);
}

export function isSuggestedPlan(value: unknown): value is SuggestedPlan {
  const plan = value as Partial<SuggestedPlan> | null;
  return Array.isArray(plan?.slots) && Array.isArray(plan.meals) && plan.meals.every((meal) => Array.isArray(meal?.options) && typeof recipeOf(meal)?.id === "string");
}

/** Whether the next message is about the suggested meals, until they are in the plan */
export function isAboutPlan(messages: ChatMessage[]): boolean {
  const last = messages.at(-1);
  return last?.role === "assistant" && last.plan !== undefined && !last.plan.isAdded;
}

/** The talk since the options were sent, or null without any */
export function planInput(messages: ChatMessage[]): AiPlanInput | null {
  const start = messages.findLastIndex((message) => message.role === "user" && message.plan !== undefined);
  const first = messages[start];
  if (first?.role !== "user" || !first.plan) return null;
  const talk = messages.slice(start);
  const shown = talk.findLast((message): message is AiMessage => message.role === "assistant" && message.plan !== undefined)?.plan;
  return {
    ...first.plan.options,
    messages: talk.slice(-aiChatMessages).map(({ role, text }) => ({ role, text })),
    current: shown?.meals.map((meal) => ({ ...placeOf(meal), ...recipeIds(recipeOf(meal)) })) ?? [],
  };
}

export function toPlanMessage({ text, meals, unfilled }: AiPlanAnswer, messages: ChatMessage[]): AiMessage {
  const slots = messages.findLast((message) => message.role === "user" && message.plan !== undefined);
  return {
    id: generateId(),
    role: "assistant",
    text,
    found: [],
    plan: { slots: slots?.role === "user" ? slots.plan?.slots ?? [] : [], meals: meals.map((meal) => ({ ...meal, chosen: 0 })), unfilled },
  };
}

const keyOf = (recipe: DiscoverRecipe) => (isCommunityRecipe(recipe) ? `${recipe.server.key}/${recipe.id}` : recipe.id);

/** The next option that no other meal shows, or null when there is none */
export function nextOption({ meals }: Pick<SuggestedPlan, "meals">, meal: SuggestedMeal): number | null {
  const shown = new Set(meals.map((other) => keyOf(recipeOf(other))));
  const { options, chosen } = meal;
  const after = options.map((_, step) => (chosen + step + 1) % options.length).slice(0, -1);
  return after.find((index) => !shown.has(keyOf(options[index]))) ?? null;
}

export function swapMeal(plan: SuggestedPlan, meal: SuggestedMeal): SuggestedPlan {
  const chosen = nextOption(plan, meal);
  return chosen === null ? plan : { ...plan, meals: plan.meals.map((other) => (other === meal ? { ...meal, chosen } : other)) };
}

export const mealsToAdd = ({ meals }: SuggestedPlan): AddMealsInput => ({
  meals: meals.map((meal) => ({ ...placeOf(meal), ...recipeIds(recipeOf(meal)), replaces: meal.replaces?.entryId ?? null })),
});
