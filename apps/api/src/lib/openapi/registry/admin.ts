import { banInputSchema, inviteInputSchema, inviteListQuerySchema, userListQuerySchema, userRoleInputSchema } from "@risu/shared/admin";
import { categoryInputSchema, categoryPatchSchema } from "@risu/shared/category";
import { instanceSettingsPatchSchema } from "@risu/shared/instance";
import { labelInputSchema, labelPatchSchema } from "@risu/shared/label";
import { logAreas, logDownloadQuerySchema, logLevels, logListQuerySchema } from "@risu/shared/log";
import { reportActionSchema, reportListQuerySchema } from "@risu/shared/report";
import { z } from "zod";
import { tagged } from "../routeDoc";
import { anyObject, itemsOf, named } from "../schemas";

const admin = tagged("Admin");

const inviteBody = named("CreateInviteInput", inviteInputSchema);
const roleBody = named("SetRoleInput", userRoleInputSchema);
const banBody = named("BanInput", banInputSchema);

const logEntry = named(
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
const logPage = named("LogEntryPage", z.object({ items: z.array(logEntry), total: z.number().int(), page: z.number().int(), pageSize: z.number().int() }));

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
  admin.post("/api/v1/admin/users/:id/revoke-sessions", "Sign a user out everywhere", "admin", { status: 204 }),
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
  admin.get("/api/v1/admin/reports", "List reports", "admin", { query: reportListQuerySchema, response: anyObject }),
  admin.get("/api/v1/admin/reports/:id", "Get a report", "admin", { response: anyObject }),
  admin.post("/api/v1/admin/reports/:id/dismiss", "Dismiss a report", "admin", { body: reportActionSchema, bodyOptional: true, response: anyObject }),
  admin.post("/api/v1/admin/reports/:id/resolve", "Resolve a report", "admin", { body: reportActionSchema, bodyOptional: true, response: anyObject }),
  admin.post("/api/v1/admin/reports/:id/make-private", "Make the reported recipe private", "admin", { body: reportActionSchema, bodyOptional: true, response: anyObject }),
  admin.post("/api/v1/admin/reports/:id/suspend-owner", "Suspend the owner of the reported content", "admin", { body: reportActionSchema, bodyOptional: true, response: anyObject }),
  admin.post("/api/v1/admin/labels", "Create a label", "admin", { body: labelInputSchema, response: anyObject, status: 201 }),
  admin.patch("/api/v1/admin/labels/:id", "Change a label", "admin", { body: labelPatchSchema, response: anyObject }),
  admin.delete("/api/v1/admin/labels/:id", "Delete a label", "admin"),
  admin.get("/api/v1/admin/backups", "List backups", "admin", { description: "The backups, and the automatic backup settings from config.yaml (`storage.backups.*`), which the app only shows.", response: z.object({ backups: z.array(anyObject), settings: z.object({ keep: z.number(), daily: z.boolean(), dailyKeep: z.number() }) }) }),
  admin.post("/api/v1/admin/backups", "Create a backup now", "admin", { rateLimited: true, response: z.object({ backup: anyObject }), status: 201 }),
  admin.get("/api/v1/admin/backups/:name", "Download a backup", "admin", { rateLimited: true, contentType: "application/octet-stream" }),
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
];
