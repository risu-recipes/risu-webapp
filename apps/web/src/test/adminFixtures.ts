import type { AdminUser } from "@risu/shared/admin";
import type { AdminReportDetail, AdminReportGroup } from "@risu/shared/report";

/** A user as the admin pages get them */
export function makeAdminUser(patch: Partial<AdminUser> = {}): AdminUser {
  return {
    id: "u1",
    email: "leo@example.com",
    name: "Leo",
    username: "leo",
    displayName: null,
    emailVerified: true,
    twoFactorEnabled: false,
    role: "user",
    banned: false,
    banReason: null,
    banExpires: null,
    createdAt: new Date(2026, 2, 3, 12).toISOString(),
    recipeCount: 31,
    ...patch,
  };
}

/** The open reports about one recipe, as the list shows them */
export function makeReportGroup(patch: Partial<AdminReportGroup> = {}): AdminReportGroup {
  return {
    id: "rep2",
    targetType: "recipe",
    targetId: "recipe1",
    title: "Plum cake",
    owner: { id: "u1", username: "mia", displayName: "Mia" },
    available: true,
    status: "open",
    count: 2,
    reasons: ["copyright", "spam"],
    latestAt: "2026-12-14T09:14:00.000Z",
    ...patch,
  };
}

/** The same with each report, as its page shows them */
export function makeReport(patch: Partial<AdminReportDetail> = {}): AdminReportDetail {
  return {
    ...makeReportGroup(),
    reports: [
      { id: "rep2", reporter: { id: "u2", username: "leo", displayName: "Leo" }, reporterServer: null, reason: "copyright", note: "Copied from a cookbook", status: "open", createdAt: "2026-12-14T09:14:00.000Z" },
      { id: "rep1", reporter: null, reporterServer: null, reason: "spam", note: null, status: "open", createdAt: "2026-12-13T09:14:00.000Z" },
    ],
    resolution: null,
    resolutionNote: null,
    resolvedBy: null,
    resolvedAt: null,
    ...patch,
  };
}
