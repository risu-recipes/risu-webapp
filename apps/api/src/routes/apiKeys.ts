import type { AppContext } from "../context";
import type { AppEnv } from "../lib/auth/types";
import { Hono } from "hono";
import { deleteApiKey, getApiKeys, postApiKey, requireApiKeysEnabled } from "../controllers/apiKeysController";
import { requireUser } from "../lib/auth/permissions";

/** Session only: the gate in lib/apiKeys/access.ts keeps keys out of here, so a key cannot make more keys */
export function apiKeyRoutes(ctx: AppContext) {
  return new Hono<AppEnv>().use(requireUser).use(requireApiKeysEnabled(ctx)).get("/", getApiKeys(ctx)).post("/", postApiKey(ctx)).delete("/:id", deleteApiKey(ctx));
}
