import { describe, expect, it } from "bun:test";
import { createTestUser } from "../../test/authHelpers";
import { useMcpTestApp } from "../../test/mcpHelpers";

const mcp = useMcpTestApp();
const { toolData, toolError } = mcp;

/** bob gets one household_invite notification for every household that invites him */
async function bobWithNotifications(count: number) {
  const { alice, secret: aliceKey } = await mcp.setup();
  const bob = await createTestUser(mcp.test.ctx);
  const bobKey = await mcp.createKey(bob);
  const managers = [aliceKey];
  for (let i = 1; i < count; i++) {
    managers.push(await mcp.createKey(await createTestUser(mcp.test.ctx)));
  }
  for (const key of managers) {
    await toolData(key, "create_household", { name: "Home" });
    await toolData(key, "invite_to_household", { userId: bob.id });
  }
  return { alice, aliceKey, bob, bobKey };
}

describe("profile tools", () => {
  it("returns the account and updates preferences and profile", async () => {
    const { secret, alice } = await mcp.setup();
    expect((await toolData(secret, "get_my_account")).user).toMatchObject({ id: alice.id, email: alice.email, units: "original", displayName: null });
    expect((await toolData(secret, "update_preferences", { units: "metric", timezone: "Europe/Berlin" })).user).toMatchObject({ units: "metric", timezone: "Europe/Berlin" });
    expect((await toolData(secret, "update_profile", { displayName: " Ali ", bio: "Bakes bread" })).user).toMatchObject({ displayName: "Ali", bio: "Bakes bread" });
    expect((await toolData(secret, "update_profile", { bio: "" })).user.bio).toBeNull();
    expect((await toolData(secret, "get_my_account")).user).toMatchObject({ units: "metric", displayName: "Ali", bio: null });
  });

  it("shows and changes the username, refusing reserved and taken ones", async () => {
    const { secret, alice, admin } = await mcp.setup();
    expect((await toolData(secret, "get_my_account")).user.username).toBe(alice.email.split("@")[0]);
    expect((await toolData(secret, "update_profile", { username: "Ali_B" })).user.username).toBe("ali_b");
    await toolError(secret, "update_profile", { username: "admin" });
    const adminName = admin.email.split("@")[0];
    expect(await toolError(secret, "update_profile", { username: adminName.toUpperCase() })).toContain("taken");
  });

  it("validates input like the REST API", async () => {
    const { secret } = await mcp.setup();
    expect(await toolError(secret, "update_preferences", {})).toContain("at least one field");
    await toolError(secret, "update_preferences", { timezone: "Mars/Olympus" });
    await toolError(secret, "update_profile", { displayName: "x".repeat(51) });
  });

  it("refuses keys without the profile scopes", async () => {
    const { alice } = await mcp.setup();
    const readOnly = await mcp.createKey(alice, ["profile:read"]);
    expect((await toolData(readOnly, "get_my_account")).user.id).toBe(alice.id);
    expect(await toolError(readOnly, "update_profile", { bio: "Hi" })).toContain("profile:write");
    const none = await mcp.createKey(alice, ["recipes:read"]);
    expect(await toolError(none, "get_my_account")).toContain("profile:read");
  });
});

describe("notification tools", () => {
  it("lists notifications with paging and the unread filter", async () => {
    const { bobKey } = await bobWithNotifications(3);
    const firstPage = await toolData(bobKey, "list_notifications", { pageSize: 2 });
    expect(firstPage).toMatchObject({ total: 3, page: 1, pageSize: 2, unread: 3 });
    expect(firstPage.items).toHaveLength(2);
    expect(firstPage.items[0]).toMatchObject({ kind: "household_invite", readAt: null });
    expect((await toolData(bobKey, "list_notifications", { page: 2, pageSize: 2 })).items).toHaveLength(1);
    expect((await toolData(bobKey, "get_unread_notification_count")).unread).toBe(3);
  });

  it("marks read, marks all read and deletes", async () => {
    const { bobKey } = await bobWithNotifications(3);
    const [first, second] = (await toolData(bobKey, "list_notifications")).items;
    expect((await toolData(bobKey, "mark_notification_read", { id: first.id })).unread).toBe(2);
    expect((await toolData(bobKey, "list_notifications", { unread: true })).total).toBe(2);
    expect((await toolData(bobKey, "delete_notification", { id: second.id })).unread).toBe(1);
    expect((await toolData(bobKey, "mark_all_notifications_read")).unread).toBe(0);
    expect((await toolData(bobKey, "list_notifications")).total).toBe(2);
  });

  it("does not let anyone read or touch another user's notifications", async () => {
    const { aliceKey, bobKey } = await bobWithNotifications(1);
    const [notification] = (await toolData(bobKey, "list_notifications")).items;
    expect((await toolData(aliceKey, "list_notifications")).total).toBe(0);
    expect(await toolError(aliceKey, "mark_notification_read", { id: notification.id })).toBe("Notification not found");
    expect(await toolError(aliceKey, "delete_notification", { id: notification.id })).toBe("Notification not found");
    expect((await toolData(bobKey, "get_unread_notification_count")).unread).toBe(1);
  });

  it("reads and updates the notification preferences", async () => {
    const { secret } = await mcp.setup();
    const before = await toolData(secret, "get_notification_preferences");
    expect(before.kinds.household_invite).toEqual({ inApp: true, email: false });
    // Admin kinds do not apply to a normal user, so they stay hidden
    expect(before.kinds.report_new).toBeUndefined();
    const after = await toolData(secret, "update_notification_preferences", { kinds: { household_invite: { email: true }, report_new: { inApp: false } } });
    expect(after.kinds.household_invite).toEqual({ inApp: true, email: true });
    expect(after.kinds.report_new).toBeUndefined();
    expect(await toolError(secret, "update_notification_preferences", { kinds: {} })).toContain("Nothing to change");
  });

  it("refuses keys without the notification scopes", async () => {
    const { alice } = await mcp.setup();
    const readOnly = await mcp.createKey(alice, ["notifications:read"]);
    expect((await toolData(readOnly, "get_unread_notification_count")).unread).toBe(0);
    expect(await toolError(readOnly, "mark_all_notifications_read")).toContain("notifications:write");
    const none = await mcp.createKey(alice, ["recipes:read"]);
    expect(await toolError(none, "list_notifications")).toContain("notifications:read");
  });
});
