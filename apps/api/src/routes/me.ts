import type { AppContext } from "../context";
import type { AppEnv } from "../lib/auth/types";
import { Hono } from "hono";
import { deleteAvatar, getExport, getMe, patchPreferences, patchProfile, postDeleteMe, postPassword, putAvatar } from "../controllers/meController";
import { getMyShareLinks } from "../controllers/shareLinksController";
import { requireUser } from "../lib/auth/permissions";
import { configuredRateLimits, rateLimits } from "../lib/auth/rateLimits";
import { limitPerUser, limitRequests } from "../lib/http/rateLimit";

export function meRoutes(ctx: AppContext) {
  return new Hono<AppEnv>()
    .use(requireUser)
    .get("/", getMe())
    .get("/export", limitRequests(ctx, "data-export", rateLimits.dataExport), getExport(ctx))
    .patch("/preferences", patchPreferences(ctx))
    .patch("/profile", patchProfile(ctx))
    .get("/share-links", getMyShareLinks(ctx))
    .put("/avatar", limitPerUser(ctx, "upload", configuredRateLimits(ctx.config).upload), putAvatar(ctx))
    .delete("/avatar", deleteAvatar(ctx))
    .post("/password", limitRequests(ctx, "set-password", rateLimits.setPassword), postPassword(ctx))
    .post("/delete", limitRequests(ctx, "account-delete", rateLimits.accountDelete), postDeleteMe(ctx));
}
