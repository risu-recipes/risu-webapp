import type { Notification } from "@risu/shared/notification";
import { describe, expect, it } from "vitest";
import { describeNotification, notificationLink } from "./describeNotification";

const base = { id: "n1", createdAt: "2026-12-16T10:00:00.000Z", readAt: null };

const publicRequest: Notification = { ...base, kind: "public_request", data: { recipeId: "r 1", title: "Plum cake", requesterName: "Mia" } };
const invite: Notification = { ...base, kind: "household_invite", data: { inviteId: "i1", householdName: "Home", inviterName: "Leo" } };
const accepted: Notification = { ...base, kind: "invite_accepted", data: { via: "instance", userName: "Anna" } };
const reportNew: Notification = { ...base, kind: "report_new", data: { reportId: "p1", targetType: "recipe", targetId: "r1", title: "Spam pie", reason: "spam" } };
const resolved: Notification = { ...base, kind: "report_resolved", data: { targetType: "recipe", targetId: "r1", title: "Spam pie", resolution: "made_private" } };

const paused: Notification = { ...base, kind: "webhook_paused", data: { webhookId: "w1", host: "hooks.example.com" } };
const communityJoined: Notification = { ...base, kind: "community_joined", data: { communityId: "c 1", communityName: "Family kitchen", otherServers: 3 } };

describe("describeNotification", () => {
  it("tells of a community with how many servers see the recipes now, and leads to its recipes", () => {
    expect(describeNotification(communityJoined)).toMatchObject({ values: { community: "Family kitchen" }, count: 3, actions: ["openDiscover", "delete"] });
    expect(notificationLink(communityJoined)).toBe("/discover?from=c%201");
  });

  it("offers to make a recipe public or to dismiss the request", () => {
    expect(describeNotification(publicRequest)).toEqual({
      textKey: "text.public_request",
      values: { name: "Mia", title: "Plum cake" },
      translated: {},
      personName: "Mia",
      actions: ["makePublic", "dismiss"],
    });
  });

  it("offers to accept, decline or delete a household invite", () => {
    const view = describeNotification(invite);
    expect(view.values).toEqual({ name: "Leo", household: "Home" });
    expect(view.actions).toEqual(["accept", "decline", "delete"]);
  });

  it("only lets an accepted invite be removed", () => {
    expect(describeNotification(accepted)).toMatchObject({ values: { name: "Anna" }, actions: ["delete"] });
  });

  it("tells a sign-up invite from a household invite", () => {
    expect(describeNotification(accepted).textKey).toBe("text.invite_accepted.instance");
    const joined: Notification = { ...base, kind: "invite_accepted", data: { via: "household", userName: "Anna", householdName: "Home" } };
    expect(describeNotification(joined)).toMatchObject({ textKey: "text.invite_accepted.household", values: { name: "Anna", household: "Home" } });
  });

  it("names the reason of a new report as a key to translate, without a person", () => {
    expect(describeNotification(reportNew)).toMatchObject({
      textKey: "text.report_new",
      translated: { reason: "reasons.spam" },
      personName: null,
      actions: ["openReports", "delete"],
    });
  });

  it("names the host of a paused webhook and offers to open the webhooks", () => {
    expect(describeNotification(paused)).toEqual({ textKey: "text.webhook_paused", values: { host: "hooks.example.com" }, translated: {}, personName: null, actions: ["openWebhooks", "delete"] });
    expect(notificationLink(paused)).toBe("/settings/webhooks");
  });

  it("picks the sentence of the resolution of a report", () => {
    expect(describeNotification(resolved).textKey).toBe("text.report_resolved.made_private");
  });
});

describe("notificationLink", () => {
  it("opens the recipe of a request and the reports for admins", () => {
    expect(notificationLink(publicRequest)).toBe("/recipe/r%201");
    expect(notificationLink(reportNew)).toBe("/admin/reports");
  });

  it("has no link for the others", () => {
    expect(notificationLink(invite)).toBeNull();
    expect(notificationLink(accepted)).toBeNull();
    expect(notificationLink(resolved)).toBeNull();
  });
});
