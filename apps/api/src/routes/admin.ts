import type { AppContext } from "../context";
import type { AppEnv } from "../lib/auth/types";
import { Hono } from "hono";
import { getAdminCommunities, getAdminCommunity, getCommunityAddress, postCommunity, postCommunityInvite, postJoin, postLeave, postMakeServerAdmin, postPreview, removeCommunityInvite, removeCommunityServer } from "../controllers/adminCommunitiesController";
import { getOverview, getSettings, patchSettings, postTestEmail } from "../controllers/adminController";
import { deleteSource, getAdminSource, getAdminSources, patchSource, postSource, postSourcePreview } from "../controllers/adminSourcesController";
import { deleteUser, getUser, getUsers, postBan, postResetLink, postRevokeSessions, postTurnOffTwoFactor, postUnban, postVerifyEmail, putRole } from "../controllers/adminUsersController";
import { deleteAdminAi, getAdminAi, postAiModels, putAdminAi } from "../controllers/aiController";
import { getBackupFile, getBackups, patchBackupSettings, postBackup, postRestoreBackup, removeBackup } from "../controllers/backupsController";
import { getAdminCategories, patchCategory, postCategory, removeCategory } from "../controllers/categoriesController";
import { getAdminFoodById, getAdminFoods, getUnmatchedFoodNameCount, getUnmatchedFoodNames, getUsdaFoods, postFood, postFoodSpelling, postIgnoredFoodName, postResetFood, postRestoreFood, putFood, removeFood, removeIgnoredFoodName } from "../controllers/foodsController";
import { deleteInvite, getInvites, postInvite } from "../controllers/invitesController";
import { patchLabel, postLabel, removeLabel } from "../controllers/labelsController";
import { getLogDownload, getLogs } from "../controllers/logsController";
import { getAdminReport, getAdminReports, postDismiss, postMakePrivate, postResolve, postSuspendOwner } from "../controllers/reportsController";
import { requireAdmin } from "../lib/auth/permissions";
import { answerRateLimit, limitPerUser, limitRequests } from "../lib/http/rateLimit";
import { rateLimits } from "../lib/http/rateLimits";
import { logAdminActions } from "../lib/logging/httpLog";

function sourceAdminRoutes(ctx: AppContext) {
  const limitReading = limitPerUser(ctx, "source-read", rateLimits.sourceRead);
  return new Hono<AppEnv>()
    .get("/", getAdminSources(ctx))
    .post("/", limitReading, postSource(ctx))
    .post("/preview", limitReading, postSourcePreview(ctx))
    .get("/:key", getAdminSource(ctx))
    .patch("/:key", limitReading, patchSource(ctx))
    .delete("/:key", deleteSource(ctx));
}

function communityAdminRoutes(ctx: AppContext) {
  const limitJoin = limitPerUser(ctx, "community-join", rateLimits.communityJoin);
  return new Hono<AppEnv>()
    .get("/", getAdminCommunities(ctx))
    .post("/", postCommunity(ctx))
    .get("/address", limitJoin, getCommunityAddress(ctx))
    .post("/preview", limitJoin, postPreview(ctx))
    .post("/join", limitJoin, postJoin(ctx))
    .get("/:id", getAdminCommunity(ctx))
    .post("/:id/invites", postCommunityInvite(ctx))
    .delete("/:id/invites/:inviteId", removeCommunityInvite(ctx))
    .post("/:id/servers/:key/make-admin", postMakeServerAdmin(ctx))
    .delete("/:id/servers/:key", removeCommunityServer(ctx))
    .post("/:id/leave", postLeave(ctx));
}

export function adminRoutes(ctx: AppContext) {
  const limitAiSetup = limitPerUser(ctx, "ai-setup", rateLimits.aiSetup);
  const routes = new Hono<AppEnv>()
    .use(requireAdmin)
    .use(logAdminActions(ctx.log))
    .get("/overview", getOverview(ctx))
    .get("/settings", getSettings(ctx))
    .patch("/settings", patchSettings(ctx))
    .post("/settings/test-email", postTestEmail(ctx))
    .get("/ai", getAdminAi(ctx))
    .put("/ai", limitAiSetup, putAdminAi(ctx))
    .post("/ai/models", limitAiSetup, postAiModels(ctx))
    .delete("/ai", deleteAdminAi(ctx))
    .get("/invites", getInvites(ctx))
    .post("/invites", postInvite(ctx))
    .delete("/invites/:id", deleteInvite(ctx))
    .get("/users", getUsers(ctx))
    .get("/users/:id", getUser(ctx))
    .put("/users/:id/role", putRole(ctx))
    .post("/users/:id/ban", postBan(ctx))
    .post("/users/:id/unban", postUnban(ctx))
    .post("/users/:id/reset-link", postResetLink(ctx))
    .post("/users/:id/revoke-sessions", postRevokeSessions(ctx))
    .post("/users/:id/verify-email", postVerifyEmail(ctx))
    .post("/users/:id/turn-off-two-factor", postTurnOffTwoFactor(ctx))
    .delete("/users/:id", deleteUser(ctx))
    .get("/categories", getAdminCategories(ctx))
    .post("/categories", postCategory(ctx))
    .patch("/categories/:id", patchCategory(ctx))
    .delete("/categories/:id", removeCategory(ctx))
    .get("/reports", getAdminReports(ctx))
    .get("/reports/:id", getAdminReport(ctx))
    .post("/reports/:id/dismiss", postDismiss(ctx))
    .post("/reports/:id/resolve", postResolve(ctx))
    .post("/reports/:id/make-private", postMakePrivate(ctx))
    .post("/reports/:id/suspend-owner", postSuspendOwner(ctx))
    .post("/labels", postLabel(ctx))
    .patch("/labels/:id", patchLabel(ctx))
    .delete("/labels/:id", removeLabel(ctx))
    .get("/foods", getAdminFoods(ctx))
    .post("/foods", postFood(ctx))
    .get("/foods/unmatched", getUnmatchedFoodNames(ctx))
    .get("/foods/unmatched/count", getUnmatchedFoodNameCount(ctx))
    .post("/foods/ignored", postIgnoredFoodName(ctx))
    .delete("/foods/ignored", removeIgnoredFoodName(ctx))
    .get("/foods/usda", getUsdaFoods())
    .get("/foods/:id", getAdminFoodById(ctx))
    .put("/foods/:id", putFood(ctx))
    .delete("/foods/:id", removeFood(ctx))
    .post("/foods/:id/spellings", postFoodSpelling(ctx))
    .post("/foods/:id/restore", postRestoreFood(ctx))
    .post("/foods/:id/reset", postResetFood(ctx))
    .get("/backups", getBackups(ctx))
    .post("/backups", limitRequests(ctx, "backup-create", rateLimits.backupCreate), postBackup(ctx))
    .patch("/backups/settings", patchBackupSettings(ctx))
    .post("/backups/:name/restore", limitRequests(ctx, "backup-create", rateLimits.backupCreate), postRestoreBackup(ctx))
    .get("/backups/:name", limitRequests(ctx, "backup-download", rateLimits.backupDownload), getBackupFile(ctx))
    .delete("/backups/:name", removeBackup(ctx))
    .get("/logs", getLogs(ctx))
    .get("/logs/download", limitRequests(ctx, "log-download", rateLimits.logDownload), getLogDownload(ctx))
    .get("/logs/download/check", answerRateLimit(ctx, "log-download", rateLimits.logDownload));
  routes.route("/sources", sourceAdminRoutes(ctx));
  if (ctx.config.communities.enabled) {
    routes.route("/communities", communityAdminRoutes(ctx));
  }
  return routes;
}
