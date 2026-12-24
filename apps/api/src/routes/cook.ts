import type { AppContext } from "../context";
import type { AppEnv } from "../lib/auth/types";
import { Hono } from "hono";
import { getCookResults, getCookSuggestions, getSimilarRecipes, getStaples, putStaples } from "../controllers/cookController";
import { requireUser } from "../lib/auth/permissions";
import { limitVisitors } from "../lib/http/rateLimit";

/** Recipes for what you have at home, and recipes like others (the only part visitors may use) */
export function cookRoutes(ctx: AppContext) {
  return new Hono<AppEnv>().get("/similar", limitVisitors(ctx), getSimilarRecipes(ctx)).use(requireUser).get("/", getCookResults(ctx)).get("/suggestions", getCookSuggestions(ctx));
}

/** The pantry basics (the household's while you are in one) */
export function staplesRoutes(ctx: AppContext) {
  return new Hono<AppEnv>().use(requireUser).get("/", getStaples(ctx)).put("/", putStaples(ctx));
}
