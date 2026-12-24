import { describe, expect, it } from "bun:test";
import { mailParts } from "./notify";

const report = { targetType: "recipe", targetId: "r1", title: "Soup" } as const;

describe("mailParts", () => {
  it("tells a report an admin looked at from one that closed because its target went away", () => {
    expect(mailParts("report_resolved", { ...report, resolution: "dismissed" }).kind).toBe("notifyReportResolved");
    expect(mailParts("report_resolved", { ...report, resolution: "target_gone" })).toEqual({ kind: "notifyReportTargetGone", values: { title: "Soup" }, path: "/notifications" });
  });

  it("leads to the page where something can be done about it", () => {
    expect(mailParts("report_new", { ...report, reportId: "x", reason: "spam" }).path).toBe("/admin/reports");
    expect(mailParts("webhook_paused", { webhookId: "w", host: "hooks.example.com" }).path).toBe("/settings/webhooks");
    expect(mailParts("household_invite", { inviteId: "i", householdName: "Home", inviterName: "Anna" })).toMatchObject({ values: { who: "Anna", household: "Home" }, path: "/notifications" });
  });
});
