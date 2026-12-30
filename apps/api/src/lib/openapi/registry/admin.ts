import type { BackupSettingsInfo } from "@risu/shared/backup";
import type { AdminFood, AdminFoodFilter, AdminFoodPage, AdminFoodSummary, UnmatchedFoodNameCount, UnmatchedFoodNames } from "@risu/shared/foods/foodApi";
import type { LogEntry } from "@risu/shared/log";
import type { Page } from "@risu/shared/page";
import { banInputSchema, inviteInputSchema, inviteListQuerySchema, userListQuerySchema, userRoleInputSchema } from "@risu/shared/admin";
import { backupSettingsPatchSchema, backupSettingsSchema } from "@risu/shared/backup";
import { categoryInputSchema, categoryPatchSchema } from "@risu/shared/category";
import { adminFoodFilters, adminFoodListQuerySchema, foodInputSchema, foodSpellingInputSchema, foodStatuses, ignoredNameSchema, usdaSearchQuerySchema } from "@risu/shared/foods/foodApi";
import { foodAisles, foodSchema, usdaFoodSchema } from "@risu/shared/foods/foodData";
import { foodLanguages } from "@risu/shared/foods/foodLanguage";
import { instanceSettingsPatchSchema } from "@risu/shared/instance";
import { labelInputSchema, labelPatchSchema } from "@risu/shared/label";
import { logAreas, logDownloadQuerySchema, logLevels, logListQuerySchema } from "@risu/shared/log";
import { reportActionSchema, reportListQuerySchema } from "@risu/shared/report";
import { z } from "zod";
import { tagged } from "../routeDoc";
import { answer, anyObject, itemsOf, named } from "../schemas";

const admin = tagged("Admin");

const inviteBody = named("CreateInviteInput", inviteInputSchema);
const roleBody = named("SetRoleInput", userRoleInputSchema);
const banBody = named("BanInput", banInputSchema);

const logEntry = answer<LogEntry>()(
  "LogEntry",
  z.object({
    id: z.number().int(),
    time: z.iso.datetime(),
    level: z.enum(logLevels),
    area: z.enum(logAreas),
    message: z.string(),
    fields: z.record(z.string(), z.unknown()).describe("Details; secrets are replaced with \"[redacted]\" before an entry is written"),
  })
);
const logPage = answer<Page<LogEntry>>()("LogEntryPage", z.object({ items: z.array(logEntry), total: z.number().int(), page: z.number().int(), pageSize: z.number().int() }));

const backupSettingsInfo = answer<BackupSettingsInfo>()("BackupSettingsInfo", z.object({ settings: backupSettingsSchema, timeZone: z.string() }));

const foodBody = named("FoodInput", foodInputSchema);
const food = named("Food", foodSchema);
const foodStatus = z.enum(foodStatuses).describe("Built in, built in with an admin's changes, or added by an admin");
const foodLanguage = z.enum(foodLanguages);
const adminFoodSummary = answer<AdminFoodSummary>()(
  "AdminFoodSummary",
  z.object({ id: z.string(), names: z.partialRecord(foodLanguage, z.object({ name: z.string() })), alsoKnownAs: z.string().optional().describe("The name a search found it by, when it is not the one in `language`"), aisle: z.enum(foodAisles), contains: foodSchema.shape.contains.describe("Its own allergens and animal products or its broader food's; null when it is not checked yet"), status: foodStatus, deleted: z.boolean() })
);
const adminFood = answer<AdminFood>()(
  "AdminFood",
  z.object({
    food,
    status: foodStatus,
    deleted: z.boolean(),
    builtIn: food.nullable().describe("The built-in version, for built-in foods"),
    parent: adminFoodSummary.nullable().describe("The broader food, also when it is deleted"),
  })
);
const adminFoodPage = answer<AdminFoodPage>()(
  "AdminFoodPage",
  z.object({
    items: z.array(adminFoodSummary),
    total: z.number().int(),
    page: z.number().int(),
    pageSize: z.number().int(),
    counts: z.object(Object.fromEntries(adminFoodFilters.map((filter) => [filter, z.number().int()])) as Record<AdminFoodFilter, z.ZodInt>).describe("Foods per filter, without the search"),
  })
);
const unmatchedNames = answer<UnmatchedFoodNames>()(
  "UnmatchedFoodNames",
  z.object({
    items: z.array(z.object({ name: z.string(), recipes: z.number().int(), language: foodLanguage, suggestion: z.object({ id: z.string(), name: z.string() }).nullable() })),
    ignored: z.array(z.string()),
  })
);

export const adminRoutes = [
  admin.get("/api/v1/admin/overview", "Instance overview", "admin", { response: anyObject }),
  admin.get("/api/v1/admin/settings", "Instance settings", "admin", { response: anyObject }),
  admin.patch("/api/v1/admin/settings", "Change instance settings", "admin", { body: instanceSettingsPatchSchema, response: anyObject }),
  admin.post("/api/v1/admin/settings/test-email", "Send a test email to yourself", "admin", { response: z.object({ sentTo: z.string() }) }),
  admin.get("/api/v1/admin/invites", "List invites", "admin", { query: inviteListQuerySchema, response: itemsOf("AdminInvites") }),
  admin.post("/api/v1/admin/invites", "Create an invite", "admin", { body: inviteBody, bodyOptional: true, response: anyObject, status: 201 }),
  admin.delete("/api/v1/admin/invites/:id", "Revoke an invite", "admin", { response: anyObject }),
  admin.get("/api/v1/admin/users", "List users", "admin", { query: userListQuerySchema, response: anyObject }),
  admin.get("/api/v1/admin/users/:id", "Get a user", "admin", { response: anyObject }),
  admin.put("/api/v1/admin/users/:id/role", "Change a user's role", "admin", { body: roleBody, response: anyObject }),
  admin.post("/api/v1/admin/users/:id/ban", "Ban a user", "admin", { body: banBody, bodyOptional: true, response: anyObject }),
  admin.post("/api/v1/admin/users/:id/unban", "Lift a ban", "admin", { response: anyObject }),
  admin.post("/api/v1/admin/users/:id/reset-link", "Create a password reset link", "admin", { response: anyObject, status: 201 }),
  admin.post("/api/v1/admin/users/:id/revoke-sessions", "Sign a user out everywhere", "admin", { description: "Ends their sessions, revokes their API keys, disconnects their AIs and turns off their calendar feed. Their webhooks stay.", status: 204 }),
  admin.post("/api/v1/admin/users/:id/verify-email", "Mark a user's email as verified", "admin", {
    description: "For instances without SMTP: an OIDC login only links to an account whose email is verified.",
    response: anyObject,
  }),
  admin.post("/api/v1/admin/users/:id/turn-off-two-factor", "Turn off a user's two-factor authentication", "admin", {
    description: "For someone who lost the authenticator and the backup codes. Not for your own account. Logged in the auth log.",
    response: anyObject,
  }),
  admin.delete("/api/v1/admin/users/:id", "Delete a user", "admin"),
  admin.get("/api/v1/admin/categories", "List categories with recipe counts", "admin", { response: z.array(anyObject) }),
  admin.post("/api/v1/admin/categories", "Create a category", "admin", { body: categoryInputSchema, response: anyObject, status: 201 }),
  admin.patch("/api/v1/admin/categories/:id", "Change a category", "admin", { body: categoryPatchSchema, response: anyObject }),
  admin.delete("/api/v1/admin/categories/:id", "Delete a category", "admin", { response: z.object({ affectedRecipes: z.number().int() }) }),
  admin.get("/api/v1/admin/foods", "List foods", "admin", {
    description: "The built-in food list with the admins' changes and own foods, searched in the names and spellings of every language, sorted by the names in `language`. A food is not translated into the languages missing in `names`: show its English name then, else any other.",
    query: adminFoodListQuerySchema,
    response: adminFoodPage,
  }),
  admin.post("/api/v1/admin/foods", "Add a food", "admin", { description: "A name in one language is enough; the others are left out until someone translates the food. A missing plural takes the name. A name another food has is refused with `food_name_taken`, whose `issues` say which names of the body they are.", body: foodBody, response: adminFood, status: 201 }),
  admin.get("/api/v1/admin/foods/unmatched", "Ingredient names that match no food", "admin", {
    description: "Most common first, with how many recipes use each name. Recipe titles are never shown; a name only in private or household recipes is listed once at least 3 people use it.",
    response: unmatchedNames,
  }),
  admin.get("/api/v1/admin/foods/unmatched/count", "How many names match no food", "admin", {
    description: "The number of names `GET /admin/foods/unmatched` lists, without working out their suggestions.",
    response: answer<UnmatchedFoodNameCount>()("UnmatchedFoodNameCount", z.object({ count: z.number().int() })),
  }),
  admin.post("/api/v1/admin/foods/ignored", "Leave a name off the unmatched list", "admin", { body: ignoredNameSchema, status: 204 }),
  admin.delete("/api/v1/admin/foods/ignored", "Put an ignored name back on the unmatched list", "admin", { query: ignoredNameSchema }),
  admin.get("/api/v1/admin/foods/usda", "Search the USDA reference list", "admin", {
    description: "USDA FoodData Central SR Legacy, nutrition per 100 g, for filling in a food's nutrition. At most 25 results.",
    query: usdaSearchQuerySchema,
    response: z.array(usdaFoodSchema),
  }),
  admin.get("/api/v1/admin/foods/:id", "Get a food", "admin", { response: adminFood }),
  admin.put("/api/v1/admin/foods/:id", "Change a food", "admin", { description: "Changes of a built-in food are kept as this server's version (see reset).", body: foodBody, response: adminFood }),
  admin.delete("/api/v1/admin/foods/:id", "Delete a food", "admin", { description: "Own foods are deleted; built-in foods are marked deleted and can be restored. Recipes that chose the food are matched by their names again." }),
  admin.post("/api/v1/admin/foods/:id/spellings", "Add a spelling to a food", "admin", { body: foodSpellingInputSchema, response: adminFood }),
  admin.post("/api/v1/admin/foods/:id/restore", "Bring back a deleted built-in food", "admin", { response: adminFood }),
  admin.post("/api/v1/admin/foods/:id/reset", "Reset a built-in food", "admin", { description: "Drops this server's changes and deletion, so the built-in version applies again.", response: adminFood }),
  admin.get("/api/v1/admin/reports", "List reports", "admin", { query: reportListQuerySchema, response: anyObject }),
  admin.get("/api/v1/admin/reports/:id", "Get a report", "admin", { response: anyObject }),
  admin.post("/api/v1/admin/reports/:id/dismiss", "Dismiss a report", "admin", { body: reportActionSchema, bodyOptional: true, response: anyObject }),
  admin.post("/api/v1/admin/reports/:id/resolve", "Resolve a report", "admin", { body: reportActionSchema, bodyOptional: true, response: anyObject }),
  admin.post("/api/v1/admin/reports/:id/make-private", "Make the reported recipe private", "admin", { body: reportActionSchema, bodyOptional: true, response: anyObject }),
  admin.post("/api/v1/admin/reports/:id/suspend-owner", "Suspend the owner of the reported content", "admin", { body: reportActionSchema, bodyOptional: true, response: anyObject }),
  admin.post("/api/v1/admin/labels", "Create a label", "admin", { body: labelInputSchema, response: anyObject, status: 201 }),
  admin.patch("/api/v1/admin/labels/:id", "Change a label", "admin", { body: labelPatchSchema, response: anyObject }),
  admin.delete("/api/v1/admin/labels/:id", "Delete a label", "admin"),
  admin.get("/api/v1/admin/backups", "List backups", "admin", { description: "The backups with the settings of the automatic ones, and the server's time zone, which the schedule goes by.", response: backupSettingsInfo.extend({ backups: z.array(anyObject) }) }),
  admin.post("/api/v1/admin/backups", "Create a backup now", "admin", { rateLimited: true, response: z.object({ backup: anyObject }), status: 201 }),
  admin.patch("/api/v1/admin/backups/settings", "Change the automatic backups", "admin", { description: "Any part of the settings. A changed schedule starts with its next run.", body: backupSettingsPatchSchema, response: backupSettingsInfo }),
  admin.post("/api/v1/admin/backups/:name/restore", "Restore a backup", "admin", {
    description: "The whole database goes back to the backup, for everyone; pictures are not part of it. The server checks the backup and answers with it, copies the current state (a backup of the kind `restore`) and restarts; every session has ended then.",
    rateLimited: true,
    response: z.object({ backup: anyObject }),
    status: 202,
  }),
  admin.get("/api/v1/admin/backups/:name", "Download a backup", "admin", { rateLimited: true, contentType: "application/vnd.sqlite3" }),
  admin.delete("/api/v1/admin/backups/:name", "Delete a backup", "admin"),
  admin.get("/api/v1/admin/logs", "List recent log entries", "admin", {
    description: "Newest first. `level` keeps one level, `minLevel` that level and the more severe ones; `q` searches the message and the details.",
    query: logListQuerySchema,
    response: logPage,
  }),
  admin.get("/api/v1/admin/logs/download", "Download log entries", "admin", {
    description: "The entries matching the same filters as the list, oldest first, as NDJSON or as the console's text lines.",
    query: logDownloadQuerySchema,
    rateLimited: true,
    contentType: "application/x-ndjson",
  }),
  admin.get("/api/v1/admin/logs/download/check", "Whether a log download would start now", "admin", {
    description: "For a page that follows the download as a link and wants to show a refusal itself: 204, or the 429 `rate_limited` the download would answer. It counts nothing against the limit.",
    status: 204,
  }),
];
