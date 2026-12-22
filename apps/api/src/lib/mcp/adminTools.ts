import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { McpCaller } from "./defineTool";
import { reportActionSchema, reportListQuerySchema } from "@risu/shared/report";
import { z } from "zod";
import { adminOverview } from "../admin/overview";
import { dismissReport, getReport, listReports, makeReportedPrivate, resolveReport } from "../reports/adminReports";
import { defineTool, toolResult } from "./defineTool";
import { registerAdminFoodTools } from "./foodTools";

const reportId = z.string().min(1).max(64).describe("The id of the report, as listed by list_reports");

const listReportsInput = reportListQuerySchema.extend({
  status: reportListQuerySchema.shape.status.describe("open (default), resolved, dismissed, or closed for resolved and dismissed together"),
});

const reportActionInput = reportActionSchema.extend({ id: reportId, note: reportActionSchema.shape.note.describe("A note for the other admins about what was done") });

/**
 * The admin area an AI app needs: the dashboard numbers, the report queue and the food names no food matches yet. Instance settings, users, invites,
 * categories, labels, backups and logs stay in the web app, and so do the steps that are hard to undo (role changes,
 * sign-up invites, suspensions).
 */
export function registerAdminTools(server: McpServer, caller: McpCaller): void {
  registerOverviewTool(server, caller);
  registerReportTools(server, caller);
  registerAdminFoodTools(server, caller);
}

function registerOverviewTool(server: McpServer, caller: McpCaller): void {
  const { ctx } = caller;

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
}
