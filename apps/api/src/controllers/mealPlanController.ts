import type { Context } from "hono";
import type { AppContext } from "../context";
import { addMealsSchema, entryInputSchema, entryPatchSchema, fillSchema, matchesQuerySchema, planSettingsSchema, planToListSchema, rangeQuerySchema, ruleInputSchema, rulePreviewSchema, slotsSchema, suggestionsQuerySchema, undoMealsSchema } from "@risu/shared/mealPlan";
import { currentUser } from "../lib/auth/permissions";
import { parseJsonBody } from "../lib/http/parseBody";
import { pathParam } from "../lib/http/pathParam";
import { addMeals } from "../lib/mealPlan/addMeals";
import { disableCalendarFeed, getCalendarFeed, renewCalendarFeed } from "../lib/mealPlan/calendarFeed";
import { addEntry, clearEntry, getPlanView, patchEntry, rerollEntry } from "../lib/mealPlan/entries";
import { fillPlan } from "../lib/mealPlan/fill";
import { matchesFor } from "../lib/mealPlan/matches";
import { updateSettings, updateSlots } from "../lib/mealPlan/plans";
import { createRule, deleteRule, listRules, previewRule, replaceRule } from "../lib/mealPlan/rules";
import { addRangeToShoppingList } from "../lib/mealPlan/toShoppingList";
import { undoMeals } from "../lib/mealPlan/undoMeals";
import { suggestionsFor } from "../lib/mealPlan/useUp";

export function getPlan(ctx: AppContext) {
  return (c: Context) => {
    const { from, to } = rangeQuerySchema.parse({ from: c.req.query("from"), to: c.req.query("to") });
    return c.json(getPlanView(ctx, currentUser(c).id, from, to));
  };
}

export function putSlots(ctx: AppContext) {
  return async (c: Context) => c.json(updateSlots(ctx, currentUser(c).id, slotsSchema.parse(await parseJsonBody(c))));
}

export function patchSettings(ctx: AppContext) {
  return async (c: Context) => c.json(updateSettings(ctx, currentUser(c).id, planSettingsSchema.parse(await parseJsonBody(c))));
}

export function getRules(ctx: AppContext) {
  return (c: Context) => c.json({ rules: listRules(ctx, currentUser(c).id) });
}

export function postRule(ctx: AppContext) {
  return async (c: Context) => c.json(createRule(ctx, currentUser(c).id, ruleInputSchema.parse(await parseJsonBody(c))), 201);
}

export function postRulePreview(ctx: AppContext) {
  return async (c: Context) => c.json(previewRule(ctx, currentUser(c).id, rulePreviewSchema.parse(await parseJsonBody(c))));
}

export function putRule(ctx: AppContext) {
  return async (c: Context) => c.json(replaceRule(ctx, currentUser(c).id, pathParam(c, "id"), ruleInputSchema.parse(await parseJsonBody(c))));
}

export function removeRule(ctx: AppContext) {
  return (c: Context) => {
    deleteRule(ctx, currentUser(c).id, pathParam(c, "id"));
    return c.body(null, 204);
  };
}

export function postEntry(ctx: AppContext) {
  return async (c: Context) => c.json(await addEntry(ctx, currentUser(c).id, entryInputSchema.parse(await parseJsonBody(c))), 201);
}

export function postMeals(ctx: AppContext) {
  return async (c: Context) => c.json(await addMeals(ctx, currentUser(c).id, addMealsSchema.parse(await parseJsonBody(c))));
}

export function postUndoMeals(ctx: AppContext) {
  return async (c: Context) => {
    undoMeals(ctx, currentUser(c).id, undoMealsSchema.parse(await parseJsonBody(c)).undoId);
    return c.body(null, 204);
  };
}

export function patchOneEntry(ctx: AppContext) {
  return async (c: Context) => c.json(await patchEntry(ctx, currentUser(c).id, pathParam(c, "id"), entryPatchSchema.parse(await parseJsonBody(c))));
}

export function deleteEntry(ctx: AppContext) {
  return (c: Context) => {
    clearEntry(ctx, currentUser(c).id, pathParam(c, "id"));
    return c.body(null, 204);
  };
}

export function postReroll(ctx: AppContext) {
  return async (c: Context) => c.json(await rerollEntry(ctx, currentUser(c).id, pathParam(c, "id")));
}

export function postFill(ctx: AppContext) {
  return async (c: Context) => c.json(await fillPlan(ctx, currentUser(c).id, fillSchema.parse((await parseJsonBody(c)) ?? {})));
}

export function postToShoppingList(ctx: AppContext) {
  return async (c: Context) => c.json(addRangeToShoppingList(ctx, currentUser(c).id, planToListSchema.parse(await parseJsonBody(c))));
}

export function getFeed(ctx: AppContext) {
  return (c: Context) => c.json(getCalendarFeed(ctx, currentUser(c).id));
}

export function postFeed(ctx: AppContext) {
  return (c: Context) => c.json(renewCalendarFeed(ctx, currentUser(c).id), 201);
}

export function deleteFeed(ctx: AppContext) {
  return (c: Context) => {
    disableCalendarFeed(ctx, currentUser(c).id);
    return c.body(null, 204);
  };
}

export function getMatches(ctx: AppContext) {
  return (c: Context) => c.json(matchesFor(ctx, currentUser(c), matchesQuerySchema.parse({ date: c.req.query("date"), slotId: c.req.query("slotId"), limit: c.req.query("limit") })));
}

export function getSuggestions(ctx: AppContext) {
  return (c: Context) => c.json(suggestionsFor(ctx, currentUser(c), suggestionsQuerySchema.parse({ date: c.req.query("date") }).date));
}
