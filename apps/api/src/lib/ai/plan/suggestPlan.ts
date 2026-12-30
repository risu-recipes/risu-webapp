import type { AiPlanAnswer, AiPlanInput } from "@risu/shared/ai";
import type { z } from "zod";
import type { AppContext } from "../../../context";
import type { AuthUser } from "../../auth/types";
import type { Candidate } from "../../mealPlan/planFill";
import type { AiMessage } from "../providers/provider";
import type { SlotChoice } from "./checkedPlan";
import type { PlanSlot } from "./planSlots";
import { addDays } from "@risu/shared/calendarDate";
import { contentsLeftOut } from "@risu/shared/foods/dietaryNeeds";
import { listCategories } from "../../categories/categories";
import { summariesByRef } from "../../communities/peerSummaries";
import { memberIdsOfOwner } from "../../households/activeOwner";
import { CodedHttpException } from "../../http/errors";
import { appLocaleOf } from "../../instance/appLocale";
import { readSettings } from "../../instance/settings";
import { getPlanView } from "../../mealPlan/entries";
import { repeatWindowDays } from "../../mealPlan/fill";
import { takenKey } from "../../mealPlan/planFill";
import { plannedRecipesOf } from "../../mealPlan/plannedRecipes";
import { planFor, toPlanInfo } from "../../mealPlan/plans";
import { fillRulesOf, loadCandidates, needsInPlan, readableIds } from "../../mealPlan/pool";
import { readerFor } from "../../permissions/reader";
import { refOf } from "../../recipes/recipeRef";
import { countedAsOne } from "../access";
import { textPart, turnsBefore } from "../talk";
import { checkedPlan } from "./checkedPlan";
import { offeredRecipes } from "./offeredRecipes";
import { planAnswerSchema, planPart, planSystemPrompt } from "./planPrompt";
import { planRange, poolOf, rulesOfSlot, slotsToFill } from "./planSlots";
import { recipeTexts } from "./recipeTexts";

const maxTextLength = 2000;

/** The talk so far, with everything about the plan in the last message */
function toMessages(messages: AiPlanInput["messages"], part: string): AiMessage[] {
  const last = messages.at(-1)?.text || "Fill these meals.";
  return [...turnsBefore(messages, { user: "Fill these meals.", assistant: "(meals)" }), { role: "user", parts: [textPart(part), textPart(last)] }];
}

/** Everything the AI may choose from, and what it is told about it */
function preparePlan(ctx: AppContext, user: Pick<AuthUser, "id">, input: AiPlanInput) {
  const plan = planFor(ctx, user.id);
  const info = toPlanInfo(ctx, plan);
  // Some may be gone since the talk began
  if (!info.slots.some(({ id }) => input.slotIds.includes(id))) {
    throw new CodedHttpException(400, "validation_failed", "Unknown slots");
  }
  const { from, to } = planRange(info, input.days);
  const { entries } = getPlanView(ctx, user.id, from, to);
  const [rules, leftOut] = [fillRulesOf(ctx, plan), contentsLeftOut(needsInPlan(ctx.db, plan))];
  const slots = slotsToFill(info, entries, input).map((slot): PlanSlot => ({ ...slot, rules: rulesOfSlot(slot, rules, input, leftOut) }));
  if (slots.length === 0) {
    throw new CodedHttpException(409, "plan_nothing_to_fill", "All these meals are planned already");
  }
  const replaced = new Set(slots.flatMap(({ replaces }) => replaces?.entryId ?? []));
  const planned = plannedRecipesOf(ctx.db, plan.id, { from: addDays(from, -repeatWindowDays), to: addDays(to, repeatWindowDays) }).filter(({ entryId }) => !replaced.has(entryId));
  const loaded = loadCandidates(ctx, plan, { withDiscover: input.includeDiscover });
  if (loaded.length === 0) {
    throw new CodedHttpException(409, "plan_without_recipes", "There are no recipes to plan with yet");
  }
  const readable = new Set(readableIds(ctx, loaded.map(({ id }) => id), memberIdsOfOwner(ctx.db, plan).map((id) => readerFor(ctx, { id }))));
  const candidates = loaded.filter(({ id }) => readable.has(id));
  const pools = slots.map((slot) => ({ slot, pool: new Set(poolOf(slot, candidates, planned)) }));
  if (pools.every(({ pool }) => pool.size === 0)) {
    throw new CodedHttpException(409, "plan_no_recipes", "No recipe suits these meals");
  }
  const byId = new Map(candidates.map((candidate) => [candidate.id, candidate]));
  const shown = new Map(input.current.map(({ date, slotId, recipeId, serverKey }) => [takenKey(date, slotId), byId.get(refOf(recipeId, serverKey))]));
  const current = new Map(pools.flatMap(({ slot, pool }): [PlanSlot, Candidate][] => {
    const candidate = shown.get(takenKey(slot.date, slot.slotId));
    return candidate && pool.has(candidate) ? [[slot, candidate]] : [];
  }));
  const texts = recipeTexts(ctx, [...new Set(pools.flatMap(({ pool }) => [...pool].map(({ id }) => id)))]);
  const offered = offeredRecipes({
    pools: pools.map(({ pool }) => [...pool]),
    texts,
    wishes: input.messages.filter(({ role }) => role === "user").map(({ text }) => text).join(" "),
    current: new Set([...current.values()].map(({ id }) => id)),
    random: Math.random,
  });
  const slotNames = new Map(info.slots.map(({ id, name }) => [id, name]));
  const part = planPart({
    offered,
    texts,
    categoryNames: new Map(listCategories(ctx.db).map(({ id, name }) => [id, name])),
    slots: pools,
    staying: entries.filter(({ id }) => !replaced.has(id)).map(({ date, slotId, title }) => ({ date, meal: slotNames.get(slotId)!, title })),
    current,
  });
  return { slots, planned, offered, current, part };
}

/** A slot the AI leaves out keeps what was suggested before */
function choicesOf({ slots, offered, current }: ReturnType<typeof preparePlan>, meals: z.output<typeof planAnswerSchema>["meals"]): SlotChoice[] {
  const named = new Map(meals.map(({ slot, recipes }) => [slot, recipes]));
  return slots.map((slot, index) => {
    const wanted = named.get(index + 1)?.flatMap((number) => offered[number - 1] ?? []);
    const kept = current.get(slot);
    return wanted ? { slot, wanted } : { slot, wanted: kept ? [kept] : [], isKept: true };
  });
}

/** Suggests a recipe for each chosen meal. Nothing is planned yet */
export async function suggestPlan(ctx: AppContext, user: Pick<AuthUser, "id" | "locale">, input: AiPlanInput, signal?: AbortSignal): Promise<AiPlanAnswer> {
  const prepared = preparePlan(ctx, user, input);
  const checked = (meals: z.output<typeof planAnswerSchema>["meals"]) => checkedPlan(choicesOf(prepared, meals), prepared.planned);
  const question = { system: planSystemPrompt(appLocaleOf(user.locale, readSettings(ctx).defaultLanguage)), messages: toMessages(input.messages, prepared.part) };
  // Checked with the answer, so a plan nobody could use does not count
  const answer = await countedAsOne(ctx, user.id, signal, (ask) => ask(question, planAnswerSchema.refine(({ meals }) => checked(meals).length > 0)));
  const plan = checked(answer.meals);
  const summaries = summariesByRef(ctx, user, plan.flatMap(({ options }) => options.map(({ id }) => id)));
  const meals = plan.flatMap(({ slot: { date, slotId, replaces }, options }) => {
    // Without those that are gone since the AI was asked
    const recipes = options.flatMap(({ id }) => summaries.get(id) ?? []);
    return recipes.length > 0 ? [{ date, slotId, options: recipes, replaces }] : [];
  });
  return { text: answer.text.trim().slice(0, maxTextLength), meals, unfilled: prepared.slots.length - meals.length };
}
