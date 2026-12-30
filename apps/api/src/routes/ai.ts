import type { AppContext } from "../context";
import type { AppEnv } from "../lib/auth/types";
import { aiImportLimits } from "@risu/shared/ai";
import { Hono } from "hono";
import { getAi, postAiImport } from "../controllers/aiController";
import { requireUser } from "../lib/auth/permissions";
import { jsonBodyLimit } from "../lib/http/jsonBodyLimit";
import { limitAtOnce } from "../lib/http/limitAtOnce";
import { limitPerUser } from "../lib/http/rateLimit";
import { rateLimits } from "../lib/http/rateLimits";

const maxAtOnce = 2;

export function aiRoutes(ctx: AppContext) {
  return new Hono<AppEnv>()
    .use(requireUser)
    .get("/", getAi(ctx))
    .post("/import", limitPerUser(ctx, "ai", rateLimits.ai), limitAtOnce(maxAtOnce), jsonBodyLimit((aiImportLimits.totalMb + 1) * 1024 * 1024), postAiImport(ctx));
}
