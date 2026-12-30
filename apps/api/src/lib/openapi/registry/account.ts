import type { NutritionProfile } from "@risu/shared/nutrition/profile";
import { apiKeyInputSchema } from "@risu/shared/apiKey";
import { dietaryNeedsSchema } from "@risu/shared/foods/dietaryNeeds";
import { importRunSchema } from "@risu/shared/import";
import { setupSchema } from "@risu/shared/instance";
import { consentInputSchema, grantUpdateSchema } from "@risu/shared/mcpAccess";
import { notificationListQuerySchema, notificationPreferencesPatchSchema } from "@risu/shared/notification";
import { activityLevels, nutritionFormulas, nutritionProfileSchema } from "@risu/shared/nutrition/profile";
import { deleteAccountSchema, preferencesSchema, profileSchema, setPasswordSchema } from "@risu/shared/user";
import { webhookInputSchema, webhookPatchSchema } from "@risu/shared/webhook";
import { z } from "zod";
import { tagged } from "../routeDoc";
import { answer, anyObject, apiKeyListSchema, createdApiKeySchema, dietaryNeedsAnswer, healthSchema, importInfoSchema, importJobSchema, importPreviewSchema, itemsOf, meSchema, myShareLinkSchema, named, publicInstanceSchema, publicUserSchema } from "../schemas";

const system = tagged("System");
const account = tagged("Account");
const keys = tagged("API keys");
const notifications = tagged("Notifications");
const webhooks = tagged("Webhooks");
const connect = tagged("Connected AIs");

const setupBody = named("SetupInput", setupSchema);
const deleteBody = named("DeleteAccountInput", deleteAccountSchema);
const setPasswordBody = named("SetPasswordInput", setPasswordSchema);
const unread = named("UnreadCount", z.object({ unread: z.number().int() }));
const webhookList = named("WebhookList", z.object({ webhooks: z.array(anyObject) }));
const nutritionProfileBody = named("NutritionProfileInput", nutritionProfileSchema);
const nutritionProfileAnswer = answer<{ profile: NutritionProfile | null }>()(
  "NutritionProfileAnswer",
  z.object({
    profile: z
      .object({
        formula: z.enum(nutritionFormulas).nullable(),
        birthYear: z.number().int().nullable(),
        heightCm: z.number().int().nullable(),
        weightKg: z.number().nullable(),
        activity: z.enum(activityLevels).nullable(),
        goalPercent: z.number().int().nullable().describe("-20 to 20 in steps of 10: negative to lose, positive to gain, 0 to keep the weight; null with an own number"),
        ownKcal: z.number().int().nullable(),
        updatedAt: z.iso.datetime(),
      })
      .nullable()
      .describe("Null when the person never set their daily needs"),
  })
);

export const accountRoutes = [
  system.get("/api/v1/health", "Health check", "none", { description: "Answers 503 with `status: error` when the database is unreachable.", response: healthSchema }),
  system.get("/api/v1/openapi.json", "This OpenAPI document", "none", { description: "Cached for an hour; switched off with `api.docs_enabled`.", response: anyObject }),
  system.get("/api/v1/instance", "Public instance settings", "none", { description: "Name, registration mode, sign-in options: what a client needs before anyone signs in.", response: publicInstanceSchema }),
  system.get("/api/v1/setup", "Whether first-run setup is still open", "none", { response: z.object({ needsSetup: z.boolean() }) }),
  system.post("/api/v1/setup", "Create the first admin", "none", {
    rateLimited: true,
    description: "Only works while no user exists; rate limited per address.",
    body: setupBody,
    response: z.object({ user: publicUserSchema }),
    status: 201,
  }),
  system.get("/api/v1/invites/:token", "Check an invite token", "none", {
    rateLimited: true,
    description: "Rate limited per address.",
    response: z.object({ valid: z.boolean(), email: z.string().nullable(), invitedBy: z.string().nullable() }),
  }),
  account.get("/api/v1/me", "The signed-in user", "session", { description: "Also works with any valid API key; it needs no scope.", response: meSchema }),
  account.get("/api/v1/me/export", "Export all your data as a zip", "session", {
    rateLimited: true,
    description: "A zip with `export.json` (format version 2) and the pictures it names by path. Rate limited per address.",
    contentType: "application/zip",
  }),
  account.get("/api/v1/me/export/check", "Whether an export would start now", "session", {
    description: "For a page that follows the export as a download link and wants to show a refusal itself: 204, or the 429 `rate_limited` the export would answer. It counts nothing against the limit.",
    status: 204,
  }),
  account.get("/api/v1/me/imports", "What an import from a file takes", "session", { description: "The largest file (`storage.max_import_mb`) and the formats the server reads.", response: importInfoSchema }),
  account.post("/api/v1/me/imports", "Upload a file to import", "session", {
    rateLimited: true,
    description: "The file is the raw body, its name the `name` query parameter. The server recognizes the format and answers with what is in the file; nothing is saved yet. 413 `import_too_large` over `storage.max_import_mb`, 415 `unsupported_import` for a file of no known format, 422 `import_unreadable` for a damaged file or one that unpacks to too much, 409 `import_busy` while another upload of the user still arrives, 507 `storage_full` while the disk is nearly full. The preview is kept for an hour; a new upload replaces it.",
    query: z.object({ name: z.string().optional().describe("The file's name") }),
    body: "file",
    response: importPreviewSchema,
    status: 201,
  }),
  account.get("/api/v1/me/imports/:id", "An import's preview, progress and summary", "session", { description: "Only the user who uploaded the file sees it.", response: importJobSchema }),
  account.post("/api/v1/me/imports/:id/run", "Run an import", "session", {
    description: "Starts the import with the preview's choices and answers at once; poll the import for its progress and summary. 409 `import_busy` while another of your imports runs, 409 `conflict` when this one ran already.",
    body: importRunSchema,
    bodyOptional: true,
    response: importJobSchema,
    status: 202,
  }),
  account.patch("/api/v1/me/preferences", "Change your preferences", "session", { body: preferencesSchema, response: meSchema }),
  account.patch("/api/v1/me/profile", "Change your public profile", "session", {
    description: "A new `username` answers 409 `username_taken` when someone else has it; links to the old username stop working.",
    body: profileSchema,
    response: meSchema,
  }),
  account.get("/api/v1/me/nutrition-profile", "Your daily needs", "session", {
    description: "Only you can read them; they are never part of public or admin data. `profile` is null when you never set them.",
    response: nutritionProfileAnswer,
  }),
  account.put("/api/v1/me/nutrition-profile", "Set your daily needs", "session", {
    description: "Replaces them. Without `ownKcal`, `formula`, `birthYear` (an adult: 18 to 110 this year), `heightCm`, `weightKg`, `activity` and `goalPercent` (-20, -10, 0, 10 or 20) are all needed. With `ownKcal` the goal is not used and saved as null.",
    body: nutritionProfileBody,
    response: nutritionProfileAnswer,
  }),
  account.delete("/api/v1/me/nutrition-profile", "Remove your daily needs", "session"),
  account.get("/api/v1/me/dietary-needs", "Your diet and allergies", "session", {
    description: "You and your household can read them (`dietaryNeeds` of `GET /api/v1/household`); they are never part of public or admin data.",
    response: z.object({ dietaryNeeds: dietaryNeedsAnswer }),
  }),
  account.put("/api/v1/me/dietary-needs", "Set your diet and allergies", "session", {
    description: "Replaces them; a field left out goes back to its default, which leaves nothing out. The meal plan's rules skip what somebody in the plan can't eat.",
    body: named("DietaryNeedsInput", dietaryNeedsSchema),
    response: z.object({ dietaryNeeds: dietaryNeedsAnswer }),
  }),
  account.get("/api/v1/me/share-links", "All your share links", "session", { description: "Links that are not revoked, newest first, with the recipe's title and the `url` to copy the link again.", response: itemsOf("MyShareLinks", myShareLinkSchema) }),
  account.put("/api/v1/me/avatar", "Upload your avatar", "session", { rateLimited: true, body: "image", response: z.object({ image: z.string() }) }),
  account.delete("/api/v1/me/avatar", "Remove your avatar", "session"),
  account.post("/api/v1/me/password", "Add a password to an account that signs in through a provider only", "session", {
    rateLimited: true,
    description: "Needs a sign-in within the last 10 minutes (403 `reauth_required`); 409 when the account has a password already.",
    body: setPasswordBody,
    status: 204,
  }),
  account.post("/api/v1/me/delete", "Delete your account", "session", { rateLimited: true, body: deleteBody, bodyOptional: true, status: 204 }),
  keys.get("/api/v1/api-keys", "List your API keys", "session", { feature: "api.enabled", description: "Keys are managed with a session only, never with a key.", response: apiKeyListSchema }),
  keys.post("/api/v1/api-keys", "Create an API key", "session", { feature: "api.enabled", description: "The secret is in the answer once and cannot be read again.", body: apiKeyInputSchema, response: createdApiKeySchema, status: 201 }),
  keys.delete("/api/v1/api-keys/:id", "Revoke an API key", "session", { feature: "api.enabled" }),
  notifications.get("/api/v1/notifications", "List notifications", "session", { query: notificationListQuerySchema, response: anyObject }),
  notifications.get("/api/v1/notifications/unread-count", "Number of unread notifications", "session", { response: unread }),
  notifications.get("/api/v1/notifications/preferences", "Notification preferences", "session", { response: anyObject }),
  notifications.patch("/api/v1/notifications/preferences", "Change notification preferences", "session", { body: notificationPreferencesPatchSchema, response: anyObject }),
  notifications.post("/api/v1/notifications/read-all", "Mark all as read", "session", { response: unread }),
  notifications.post("/api/v1/notifications/:id/read", "Mark one as read", "session", { response: unread }),
  notifications.delete("/api/v1/notifications/:id", "Delete a notification", "session", { response: unread }),
  webhooks.get("/api/v1/webhooks", "List your webhooks", "session", { feature: "webhooks.enabled", response: webhookList }),
  webhooks.post("/api/v1/webhooks", "Create a webhook", "session", { feature: "webhooks.enabled", description: "The signing secret is in the answer once.", body: webhookInputSchema, response: anyObject, status: 201 }),
  webhooks.get("/api/v1/webhooks/:id", "Get a webhook with its recent deliveries", "session", { feature: "webhooks.enabled", response: anyObject }),
  webhooks.patch("/api/v1/webhooks/:id", "Change a webhook", "session", { feature: "webhooks.enabled", body: webhookPatchSchema, response: anyObject }),
  webhooks.delete("/api/v1/webhooks/:id", "Delete a webhook", "session", { feature: "webhooks.enabled" }),
  webhooks.post("/api/v1/webhooks/:id/regenerate-secret", "Create a new signing secret", "session", { feature: "webhooks.enabled", response: anyObject }),
  connect.get("/api/v1/oauth/requests/:id", "What an app that asks to connect is called", "none", { description: "For the login and consent pages of the OAuth flow (docs/mcp.md). Answers 404 `mcp_disabled` while connecting AIs is off.", response: anyObject }),
  connect.post("/api/v1/oauth/requests/:id/consent", "Allow an app access", "session", { description: "Only from the app's own pages (`Origin` must be the instance). Answers with the address to send the browser back to, carrying the code.", body: consentInputSchema, response: anyObject }),
  connect.post("/api/v1/oauth/requests/:id/deny", "Refuse an app access", "none", { description: "Only from the app's own pages. Answers with the address to send the browser back to, carrying `error=access_denied`.", response: anyObject }),
  connect.get("/api/v1/oauth/grants", "List your connected AIs", "session", { response: anyObject }),
  connect.patch("/api/v1/oauth/grants/:id", "Change what a connected AI may do", "session", { description: "Without `days` the end stays as it is. Applies to the tokens it already has.", body: grantUpdateSchema, response: anyObject }),
  connect.delete("/api/v1/oauth/grants/:id", "Disconnect an AI", "session", { description: "Its tokens stop working at once." }),
  webhooks.post("/api/v1/webhooks/:id/test", "Send a test event", "session", { rateLimited: true, feature: "webhooks.enabled", response: anyObject }),
];
