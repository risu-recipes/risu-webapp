import type { AppContext } from "../context";
import type { AppEnv } from "../lib/auth/types";
import { aiImportLimits } from "@risu/shared/ai";
import { Hono } from "hono";
import { getAi, postAiAction, postAiChat, postAiImport, postAiPlan } from "../controllers/aiController";
import { requireUser } from "../lib/auth/permissions";
import { jsonBodyLimit } from "../lib/http/jsonBodyLimit";
import { limitAtOnce } from "../lib/http/limitAtOnce";
import { limitPerUser } from "../lib/http/rateLimit";
import { rateLimits } from "../lib/http/rateLimits";

const maxAtOnce = 2;

export function aiRoutes(ctx: AppContext) {
  // One of each for all, so they share the limits
  const asks = [limitPerUser(ctx, "ai", rateLimits.ai), limitAtOnce(maxAtOnce), jsonBodyLimit((aiImportLimits.totalMb + 1) * 1024 * 1024)] as const;
  return new Hono<AppEnv>()
    .use(requireUser)
    .get("/", getAi(ctx))
    .post("/import", ...asks, postAiImport(ctx))
    .post("/chat", ...asks, postAiChat(ctx))
    .post("/plan", ...asks, postAiPlan(ctx))
    // Asks no AI, so it works after the last request of the month too
    .post("/actions", postAiAction(ctx));
}
