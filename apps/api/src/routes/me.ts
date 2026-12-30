import type { AppContext } from "../context";
import type { AppEnv } from "../lib/auth/types";
import { Hono } from "hono";
import { getMyDietaryNeeds, putMyDietaryNeeds } from "../controllers/dietaryNeedsController";
import { getImportInfo, getImportJob, postImport, postImportRun } from "../controllers/importsController";
import { deleteAvatar, getExport, getMe, patchPreferences, patchProfile, postDeleteMe, postPassword, putAvatar } from "../controllers/meController";
import { deleteMyNutritionProfile, getMyNutritionProfile, putMyNutritionProfile } from "../controllers/nutritionProfileController";
import { getMyShareLinks } from "../controllers/shareLinksController";
import { requireUser } from "../lib/auth/permissions";
import { answerRateLimit, limitPerUser, limitRequests } from "../lib/http/rateLimit";
import { configuredRateLimits, rateLimits } from "../lib/http/rateLimits";

export function meRoutes(ctx: AppContext) {
  return new Hono<AppEnv>()
    .use(requireUser)
    .get("/", getMe())
    .get("/export", limitRequests(ctx, "data-export", rateLimits.dataExport), getExport(ctx))
    .get("/export/check", answerRateLimit(ctx, "data-export", rateLimits.dataExport))
    .get("/imports", getImportInfo(ctx))
    .post("/imports", limitPerUser(ctx, "data-import", rateLimits.dataImport), postImport(ctx))
    .get("/imports/:id", getImportJob(ctx))
    .post("/imports/:id/run", postImportRun(ctx))
    .patch("/preferences", patchPreferences(ctx))
    .patch("/profile", patchProfile(ctx))
    .get("/nutrition-profile", getMyNutritionProfile(ctx))
    .put("/nutrition-profile", putMyNutritionProfile(ctx))
    .delete("/nutrition-profile", deleteMyNutritionProfile(ctx))
    .get("/dietary-needs", getMyDietaryNeeds(ctx))
    .put("/dietary-needs", putMyDietaryNeeds(ctx))
    .get("/share-links", getMyShareLinks(ctx))
    .put("/avatar", limitPerUser(ctx, "upload", configuredRateLimits(ctx.config).upload), putAvatar(ctx))
    .delete("/avatar", deleteAvatar(ctx))
    .post("/password", limitRequests(ctx, "set-password", rateLimits.setPassword), postPassword(ctx))
    .post("/delete", limitRequests(ctx, "account-delete", rateLimits.accountDelete), postDeleteMe(ctx));
}
