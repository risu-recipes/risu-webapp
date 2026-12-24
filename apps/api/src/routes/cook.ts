import type { AppContext } from "../context";
import type { AppEnv } from "../lib/auth/types";
import { Hono } from "hono";
import { getCookResults, getCookSuggestions, getStaples, putStaples } from "../controllers/cookController";
import { requireUser } from "../lib/auth/permissions";

/** Recipes for what you have at home */
export function cookRoutes(ctx: AppContext) {
  return new Hono<AppEnv>().use(requireUser).get("/", getCookResults(ctx)).get("/suggestions", getCookSuggestions(ctx));
}

/** What is always at home (the household's while you are in one) */
export function staplesRoutes(ctx: AppContext) {
  return new Hono<AppEnv>().use(requireUser).get("/", getStaples(ctx)).put("/", putStaples(ctx));
}
