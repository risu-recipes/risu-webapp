import type { AppContext } from "../context";
import type { AppEnv } from "../lib/auth/types";
import { Hono } from "hono";
import { deleteEntry, deleteFeed, getFeed, getMatches, getPlan, getRules, getSuggestions, patchOneEntry, patchSettings, postEntry, postFeed, postFill, postMeals, postReroll, postRule, postRulePreview, postToShoppingList, postUndoMeals, putRule, putSlots, removeRule } from "../controllers/mealPlanController";
import { getPlannedCover, getPlannedCoverThumb, getPlannedRecipe, getPlannedStepPicture, postPlannedCopy } from "../controllers/plannedRecipesController";
import { requireUser } from "../lib/auth/permissions";

export function mealPlanRoutes(ctx: AppContext) {
  return new Hono<AppEnv>()
    .use(requireUser)
    .get("/", getPlan(ctx))
    .put("/slots", putSlots(ctx))
    .patch("/settings", patchSettings(ctx))
    .get("/suggestions", getSuggestions(ctx))
    .get("/matches", getMatches(ctx))
    .get("/rules", getRules(ctx))
    .post("/rules", postRule(ctx))
    .post("/rules/preview", postRulePreview(ctx))
    .put("/rules/:id", putRule(ctx))
    .delete("/rules/:id", removeRule(ctx))
    .post("/entries", postEntry(ctx))
    .patch("/entries/:id", patchOneEntry(ctx))
    .delete("/entries/:id", deleteEntry(ctx))
    .post("/entries/:id/reroll", postReroll(ctx))
    .post("/meals", postMeals(ctx))
    .post("/meals/undo", postUndoMeals(ctx))
    .get("/recipes/:id", getPlannedRecipe(ctx))
    .post("/recipes/:id/copy", postPlannedCopy(ctx))
    .get("/recipes/:id/images/cover", getPlannedCover(ctx))
    .get("/recipes/:id/images/cover-thumb", getPlannedCoverThumb(ctx))
    .get("/recipes/:id/images/steps/:stepId", getPlannedStepPicture(ctx))
    .post("/fill", postFill(ctx))
    .get("/calendar-feed", getFeed(ctx))
    .post("/calendar-feed", postFeed(ctx))
    .delete("/calendar-feed", deleteFeed(ctx))
    .post("/shopping-list", postToShoppingList(ctx));
}
