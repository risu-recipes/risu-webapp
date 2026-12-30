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
const keyOf = (recipe: DiscoverRecipe) => (isCommunityRecipe(recipe) ? `${recipe.server.key}/${recipe.id}` : recipe.id);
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

/** The talk since the options were sent, with the meals suggested last, or null without any */
function planTalk(messages: ChatMessage[]): { request: PlanRequest; talk: ChatMessage[]; shown: SuggestedPlan | undefined } | null {
  const start = messages.findLastIndex((message) => message.role === "user" && message.plan !== undefined);
  const first = messages[start];
  if (first?.role !== "user" || !first.plan) return null;
  const talk = messages.slice(start);
  return { request: first.plan, talk, shown: talk.findLast((message): message is AiMessage => message.role === "assistant" && message.plan !== undefined)?.plan };
}

export function planInput(messages: ChatMessage[]): AiPlanInput | null {
  const about = planTalk(messages);
  return about && {
    ...about.request.options,
    messages: about.talk.slice(-aiChatMessages).map(({ role, text }) => ({ role, text })),
    current: about.shown?.meals.map((meal) => ({ ...placeOf(meal), ...recipeIds(recipeOf(meal)) })) ?? [],
  };
}

/** A meal that stays comes back without what to swap it for, so that is taken from before */
function toSuggestedMeal(meal: AiPlanMeal, shown: SuggestedPlan | undefined): SuggestedMeal {
  const before = shown?.meals.find(({ date, slotId }) => date === meal.date && slotId === meal.slotId);
  const stays = before !== undefined && meal.options.length === 1 && keyOf(recipeOf(before)) === keyOf(meal.options[0]);
  return stays ? { ...meal, options: before.options, chosen: before.chosen } : { ...meal, chosen: 0 };
}

export function toPlanMessage({ text, meals, unfilled }: AiPlanAnswer, messages: ChatMessage[]): AiMessage {
  const about = planTalk(messages);
  return {
    id: generateId(),
    role: "assistant",
    text,
    found: [],
    plan: { slots: about?.request.slots ?? [], meals: meals.map((meal) => toSuggestedMeal(meal, about?.shown)), unfilled },
  };
}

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
  meals: meals.map((meal) => ({ ...placeOf(meal), ...recipeIds(recipeOf(meal)), replaces: meal.replaces })),
});
