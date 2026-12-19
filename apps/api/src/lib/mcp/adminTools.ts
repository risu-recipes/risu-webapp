import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { McpCaller } from "./defineTool";
import { banInputSchema, inviteListQuerySchema, userListQuerySchema } from "@risu/shared/admin";
import { categoryInputSchema, categoryPatchSchema } from "@risu/shared/category";
import { instanceSettingsPatchSchema } from "@risu/shared/instance";
import { labelInputSchema, labelPatchSchema } from "@risu/shared/label";
import { logListQuerySchema } from "@risu/shared/log";
import { reportActionSchema, reportListQuerySchema } from "@risu/shared/report";
import { z } from "zod";
import { adminOverview, adminSettings } from "../admin/overview";
import { banUser, listUsers, revokeSessions, unbanUser } from "../admin/users";
import { rateLimits } from "../auth/rateLimits";
import { createBackup, listBackups } from "../backups/backups";
import { createCategory, deleteCategory, listAdminCategories, updateCategory } from "../categories/categories";
import { limitAction } from "../http/rateLimit";
import { updateSettings } from "../instance/settings";
import { revokeOpenInvite } from "../invites/adminInvites";
import { listInvites } from "../invites/invites";
import { createLabel, deleteLabel, updateLabel } from "../labels/labels";
import { listLogEntries } from "../logging/logQueries";
import { dismissReport, getReport, listReports, makeReportedPrivate, resolveReport, suspendReportedOwner } from "../reports/adminReports";
import { defineTool, toolResult } from "./defineTool";

const idOf = (what: string, listedBy: string) => z.string().min(1).max(64).describe(`The id of the ${what}, as listed by ${listedBy}`);
const userId = idOf("user", "list_users");
const inviteId = idOf("invite", "list_invites");
const categoryId = idOf("category", "list_admin_categories");
const labelId = idOf("label", "list_labels");
const reportId = idOf("report", "list_reports");

// safeExtend keeps the shared "at least one setting" rule
const settingsInput = instanceSettingsPatchSchema.safeExtend({
  instanceName: instanceSettingsPatchSchema.shape.instanceName.describe("The name of this instance, shown in the app and in mails"),
  defaultLanguage: instanceSettingsPatchSchema.shape.defaultLanguage.describe("Language code for visitors and new accounts, e.g. en or de"),
  registration: instanceSettingsPatchSchema.shape.registration.describe("open: anyone can sign up. invite: only with an invite link. closed: nobody can sign up"),
  publicContent: instanceSettingsPatchSchema.shape.publicContent.describe("Whether visitors who are not signed in can browse public recipes"),
});

const listUsersInput = userListQuerySchema.extend({ q: userListQuerySchema.shape.q.describe("Search text: matches email, username, name and display name") });
const suspendInput = banInputSchema.extend({
  id: userId,
  reason: banInputSchema.shape.reason.describe("Why, for the admins and the user"),
  expiresAt: banInputSchema.shape.expiresAt.describe("When the suspension ends, ISO 8601; permanent if left out"),
});
const listInvitesInput = inviteListQuerySchema.extend({ status: inviteListQuerySchema.shape.status.describe("Only invites with this status; all if left out") });

const createCategoryInput = categoryInputSchema.extend({
  name: categoryInputSchema.shape.name.describe("The name of the category, unique on this instance"),
  icon: categoryInputSchema.shape.icon.describe("An icon id (default pot)"),
  tint: categoryInputSchema.shape.tint.describe("A colour id, or null for none"),
});
// The patch is checked with the shared schema in the tool: the id would satisfy its "at least one field" rule
const updateCategoryInput = z.object({
  id: categoryId,
  name: categoryPatchSchema.shape.name.describe("The new name"),
  icon: categoryPatchSchema.shape.icon.describe("The new icon id"),
  tint: categoryPatchSchema.shape.tint.describe("The new colour id, or null for none"),
});

const createLabelInput = labelInputSchema.extend({
  text: labelInputSchema.shape.text.describe("The text of the label"),
  color: labelInputSchema.shape.color.describe("A colour id"),
  icon: labelInputSchema.shape.icon.describe("An icon id"),
});
const updateLabelInput = z.object({
  id: labelId,
  text: labelPatchSchema.shape.text.describe("The new text"),
  color: labelPatchSchema.shape.color.describe("The new colour id"),
  icon: labelPatchSchema.shape.icon.describe("The new icon id"),
});

const listReportsInput = reportListQuerySchema.extend({
  status: reportListQuerySchema.shape.status.describe("open (default), resolved, dismissed, or closed for resolved and dismissed together"),
});
const listLogsInput = logListQuerySchema.extend({
  level: logListQuerySchema.shape.level.describe("Only entries of exactly this level"),
  minLevel: logListQuerySchema.shape.minLevel.describe("This level and the more severe ones, e.g. warn for warnings and errors"),
  area: logListQuerySchema.shape.area.describe("Only entries of this part of the server"),
  from: logListQuerySchema.shape.from.describe("Only entries at or after this time, ISO 8601"),
  to: logListQuerySchema.shape.to.describe("Only entries before this time, ISO 8601"),
  q: logListQuerySchema.shape.q.describe("Search text: matches the message and the details"),
});

const reportActionInput = reportActionSchema.extend({ id: reportId, note: reportActionSchema.shape.note.describe("A note for the other admins about what was done") });

/**
 * The admin area: users, invites, instance settings, categories, labels, reports, backups and logs (admins only). Role
 * changes and new sign-up invites stay in the web app, so a leaked key cannot make itself an admin account.
 */
export function registerAdminTools(server: McpServer, caller: McpCaller): void {
  registerInstanceTools(server, caller);
  registerInviteTools(server, caller);
  registerUserTools(server, caller);
  registerCategoryTools(server, caller);
  registerLabelTools(server, caller);
  registerReportTools(server, caller);
  registerBackupTools(server, caller);
  registerLogTools(server, caller);
}

function registerInstanceTools(server: McpServer, caller: McpCaller): void {
  const { ctx, user } = caller;

  defineTool(
    server,
    caller,
    "get_admin_overview",
    {
      title: "Get the admin overview",
      description: "Counts of users, admins, open invites, open reports and recipes, the image storage used in bytes and the app version.",
      scope: "admin:read",
      input: z.object({}),
      readOnly: true,
      admin: true,
    },
    () => {
      const overview = adminOverview(ctx);
      return toolResult(`${overview.users} users, ${overview.recipes} recipes, ${overview.openReports} open reports`, { ...overview });
    }
  );

  defineTool(
    server,
    caller,
    "get_instance_settings",
    {
      title: "Get the instance settings",
      description: "Returns the instance name, default language, registration mode, whether public content is on, and whether email (SMTP) is set up.",
      scope: "admin:read",
      input: z.object({}),
      readOnly: true,
      admin: true,
    },
    () => toolResult("Instance settings", { ...adminSettings(ctx) })
  );

  defineTool(
    server,
    caller,
    "update_instance_settings",
    {
      title: "Update the instance settings",
      description: "Changes the given instance settings; the others stay as they are. Returns all settings.",
      scope: "admin:write",
      input: settingsInput,
      readOnly: false,
      admin: true,
    },
    (patch) => {
      updateSettings(ctx, patch, user.id);
      return toolResult("Updated the instance settings", { ...adminSettings(ctx) });
    }
  );
}

/** Listing and revoking only: a key never makes a sign-up link (see lib/apiKeys/access.ts) */
function registerInviteTools(server: McpServer, caller: McpCaller): void {
  const { ctx } = caller;

  defineTool(
    server,
    caller,
    "list_invites",
    { title: "List invites", description: "Lists the invites to sign up on this instance, newest first (without their links).", scope: "admin:read", input: listInvitesInput, readOnly: true, admin: true },
    ({ status }) => {
      const items = listInvites(ctx.db, status);
      return toolResult(`${items.length} invites`, { items });
    }
  );

  defineTool(
    server,
    caller,
    "revoke_invite",
    { title: "Revoke an invite", description: "Revokes an open invite, so its link stops working.", scope: "admin:write", input: z.object({ id: inviteId }), readOnly: false, destructive: true, admin: true },
    ({ id }) => toolResult("Revoked the invite", { ...revokeOpenInvite(ctx, id) })
  );
}

function registerUserTools(server: McpServer, caller: McpCaller): void {
  const { ctx, user } = caller;

  defineTool(
    server,
    caller,
    "list_users",
    {
      title: "List users",
      description: "Lists the accounts of this instance, newest first, with role, suspension and recipe count. Search by email or name.",
      scope: "admin:read",
      input: listUsersInput,
      readOnly: true,
      admin: true,
    },
    (query) => {
      const page = listUsers(ctx, query);
      return toolResult(`${page.total} users, page ${page.page}`, { ...page });
    }
  );

  defineTool(
    server,
    caller,
    "suspend_user",
    {
      title: "Suspend a user",
      description: "Suspends (bans) a user until the given time or for good, and signs them out everywhere. You cannot suspend yourself.",
      scope: "admin:write",
      input: suspendInput,
      readOnly: false,
      destructive: true,
      admin: true,
    },
    async ({ id, reason, expiresAt }) => {
      const suspended = await banUser(ctx, user.id, id, { reason, expiresAt: expiresAt ? new Date(expiresAt) : undefined });
      return toolResult(`Suspended ${suspended.email}`, { ...suspended });
    }
  );

  defineTool(
    server,
    caller,
    "unsuspend_user",
    { title: "Lift a suspension", description: "Lifts the suspension of a user, so they can sign in again.", scope: "admin:write", input: z.object({ id: userId }), readOnly: false, admin: true },
    async ({ id }) => {
      const lifted = await unbanUser(ctx, id);
      return toolResult(`Lifted the suspension of ${lifted.email}`, { ...lifted });
    }
  );

  defineTool(
    server,
    caller,
    "revoke_user_sessions",
    {
      title: "Sign a user out everywhere",
      description: "Ends every session of a user and revokes their API keys, so they have to sign in again on all their devices.",
      scope: "admin:write",
      input: z.object({ id: userId }),
      readOnly: false,
      destructive: true,
      admin: true,
    },
    async ({ id }) => {
      await revokeSessions(ctx, id);
      return toolResult("Signed the user out everywhere", { id });
    }
  );
}

function registerCategoryTools(server: McpServer, caller: McpCaller): void {
  const { ctx } = caller;

  defineTool(
    server,
    caller,
    "list_admin_categories",
    {
      title: "List categories with counts",
      description: "Lists the recipe categories with how many recipes use each (everyone's, private ones included).",
      scope: "admin:read",
      input: z.object({}),
      readOnly: true,
      admin: true,
    },
    () => {
      const items = listAdminCategories(ctx.db);
      return toolResult(`${items.length} categories`, { items });
    }
  );

  defineTool(
    server,
    caller,
    "create_category",
    { title: "Create a category", description: "Creates a recipe category for everyone on this instance.", scope: "admin:write", input: createCategoryInput, readOnly: false, admin: true },
    (input) => {
      const category = createCategory(ctx, input);
      return toolResult(`Created category "${category.name}" with id ${category.id}`, { ...category });
    }
  );

  defineTool(
    server,
    caller,
    "update_category",
    { title: "Update a category", description: "Changes the given fields of a category; the others stay as they are.", scope: "admin:write", input: updateCategoryInput, readOnly: false, admin: true },
    ({ id, ...patch }) => {
      const category = updateCategory(ctx, id, categoryPatchSchema.parse(patch));
      return toolResult(`Updated category "${category.name}"`, { ...category });
    }
  );

  defineTool(
    server,
    caller,
    "delete_category",
    { title: "Delete a category", description: "Deletes a category and takes it off every recipe that has it.", scope: "admin:write", input: z.object({ id: categoryId }), readOnly: false, destructive: true, admin: true },
    ({ id }) => {
      const result = deleteCategory(ctx, id);
      return toolResult(`Deleted the category; ${result.affectedRecipes} recipes had it`, { ...result });
    }
  );
}

function registerLabelTools(server: McpServer, caller: McpCaller): void {
  const { ctx } = caller;

  defineTool(
    server,
    caller,
    "create_label",
    { title: "Create a label", description: "Creates a label everyone on this instance can put on recipes. Labels are listed by text.", scope: "admin:write", input: createLabelInput, readOnly: false, admin: true },
    (input) => {
      const label = createLabel(ctx, input);
      return toolResult(`Created label "${label.text}" with id ${label.id}`, { ...label });
    }
  );

  defineTool(
    server,
    caller,
    "update_label",
    { title: "Update a label", description: "Changes the given fields of a label; the others stay as they are.", scope: "admin:write", input: updateLabelInput, readOnly: false, admin: true },
    ({ id, ...patch }) => {
      const label = updateLabel(ctx, id, labelPatchSchema.parse(patch));
      return toolResult(`Updated label "${label.text}"`, { ...label });
    }
  );

  defineTool(
    server,
    caller,
    "delete_label",
    { title: "Delete a label", description: "Deletes a label and takes it off everyone's recipes.", scope: "admin:write", input: z.object({ id: labelId }), readOnly: false, destructive: true, admin: true },
    ({ id }) => {
      deleteLabel(ctx, id);
      return toolResult("Deleted the label", { id });
    }
  );
}

function registerReportTools(server: McpServer, caller: McpCaller): void {
  const { ctx, user } = caller;

  defineTool(
    server,
    caller,
    "list_reports",
    {
      title: "List reports",
      description: "Lists reported recipes, collections and profiles: one entry per reported thing, with its reports counted.",
      scope: "admin:read",
      input: listReportsInput,
      readOnly: true,
      admin: true,
    },
    (query) => {
      const page = listReports(ctx, query);
      return toolResult(`${page.total} reported, page ${page.page}`, { ...page });
    }
  );

  defineTool(
    server,
    caller,
    "get_report",
    { title: "Get a report", description: "Returns a reported recipe, collection or profile with every report on it.", scope: "admin:read", input: z.object({ id: reportId }), readOnly: true, admin: true },
    ({ id }) => toolResult("Report", { ...getReport(ctx, id) })
  );

  defineTool(
    server,
    caller,
    "dismiss_report",
    { title: "Dismiss a report", description: "Closes the open reports on this thing without doing anything about it.", scope: "admin:write", input: reportActionInput, readOnly: false, admin: true },
    ({ id, note }) => toolResult("Dismissed the reports", { ...dismissReport(ctx, user.id, id, { note }) })
  );

  defineTool(
    server,
    caller,
    "resolve_report",
    {
      title: "Resolve a report",
      description: "Closes the open reports on this thing as dealt with, for when it was handled some other way.",
      scope: "admin:write",
      input: reportActionInput,
      readOnly: false,
      admin: true,
    },
    ({ id, note }) => toolResult("Resolved the reports", { ...resolveReport(ctx, user.id, id, { note }) })
  );

  defineTool(
    server,
    caller,
    "make_reported_content_private",
    {
      title: "Make reported content private",
      description: "Makes the reported public recipe or collection private and closes its reports. The owner can make it public again.",
      scope: "admin:write",
      input: reportActionInput,
      readOnly: false,
      destructive: true,
      admin: true,
    },
    ({ id, note }) => toolResult("Made it private and closed the reports", { ...makeReportedPrivate(ctx, user.id, id, { note }) })
  );

  defineTool(
    server,
    caller,
    "suspend_reported_owner",
    {
      title: "Suspend the reported owner",
      description: "Suspends for good the owner of the reported recipe or collection, or the reported user, and closes the reports. The note stays with the reports and is not shown to the owner; to give them a reason, use suspend_user instead. unsuspend_user lifts it.",
      scope: "admin:write",
      input: reportActionInput,
      readOnly: false,
      destructive: true,
      admin: true,
    },
    async ({ id, note }) => toolResult("Suspended the owner and closed the reports", { ...(await suspendReportedOwner(ctx, user.id, id, { note })) })
  );
}

function registerBackupTools(server: McpServer, caller: McpCaller): void {
  const { ctx, user } = caller;

  defineTool(
    server,
    caller,
    "list_backups",
    {
      title: "List backups",
      description: "Lists the database backups on the server, newest first. Downloading and deleting them is only possible in the web app; restoring one is a manual file swap on the server (see the README).",
      scope: "admin:read",
      input: z.object({}),
      readOnly: true,
      admin: true,
    },
    () => {
      const items = listBackups(ctx);
      return toolResult(`${items.length} backups`, { items });
    }
  );

  defineTool(
    server,
    caller,
    "create_backup",
    { title: "Create a backup", description: "Writes a copy of the database to the backup folder on the server (images are not part of it).", scope: "admin:write", input: z.object({}), readOnly: false, admin: true },
    async () => {
      // The REST endpoint counts per address; a tool call has none, so this counts per user
      limitAction(ctx, `backup-create:user:${user.id}`, rateLimits.backupCreate);
      const backup = await createBackup(ctx);
      return toolResult(`Created backup ${backup.name}`, { ...backup });
    }
  );
}

/** Reading only: the download of the whole log stays in the web app (see lib/apiKeys/access.ts) */
function registerLogTools(server: McpServer, caller: McpCaller): void {
  const { ctx } = caller;

  defineTool(
    server,
    caller,
    "list_logs",
    {
      title: "List recent log entries",
      description: "Lists the server's recent log entries, newest first: sign-ins, admin actions, webhook deliveries, backups, errors. Secrets in the details are redacted.",
      scope: "admin:read",
      input: listLogsInput,
      readOnly: true,
      admin: true,
    },
    (query) => {
      const page = listLogEntries(ctx.db, query);
      return toolResult(`${page.total} log entries, page ${page.page}`, { ...page });
    }
  );
}
