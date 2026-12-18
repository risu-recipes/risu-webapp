import type { CreatedHouseholdInvite, Household } from "@risu/shared/household";
import { describe, expect, it } from "bun:test";
import { eq } from "drizzle-orm";
import { user as userTable } from "../../db/schema";
import { createTestUser } from "../../test/authHelpers";
import { useMcpTestApp } from "../../test/mcpHelpers";

const mcp = useMcpTestApp();
const { toolData, toolError } = mcp;

/** alice manages a household; bob has a key and is not in it yet */
async function twoUsers() {
  const { alice, secret } = await mcp.setup();
  const bob = await createTestUser(mcp.test.ctx);
  return { alice, aliceKey: secret, bob, bobKey: await mcp.createKey(bob) };
}

async function createHousehold(secret: string): Promise<Household> {
  return (await toolData<{ household: Household }>(secret, "create_household", { name: "Home" })).household;
}

async function invite(secret: string, args: Record<string, unknown>): Promise<CreatedHouseholdInvite> {
  return (await toolData<{ invite: CreatedHouseholdInvite }>(secret, "invite_to_household", args)).invite;
}

/** alice manages "Home" and bob has joined it */
async function sharedHousehold() {
  const users = await twoUsers();
  await createHousehold(users.aliceKey);
  const { id } = await invite(users.aliceKey, { userId: users.bob.id });
  await toolData(users.bobKey, "accept_household_invite", { id, confirm: true });
  return users;
}

describe("household tools", () => {
  it("creates, reads and renames a household", async () => {
    const { secret, alice } = await mcp.setup();
    expect((await toolData(secret, "get_household")).household).toBeNull();
    const created = await createHousehold(secret);
    expect(created).toMatchObject({ name: "Home", role: "manager", members: [{ userId: alice.id, role: "manager" }] });
    expect((await toolData(secret, "update_household", { name: "Flat" })).household.name).toBe("Flat");
    expect((await toolData(secret, "get_household")).household).toMatchObject({ id: created.id, name: "Flat" });
  });

  it("validates input like the REST API", async () => {
    const { secret } = await mcp.setup();
    await createHousehold(secret);
    expect(await toolError(secret, "update_household", {})).toContain("at least one field");
    expect(await toolError(secret, "create_household", { name: "Again" })).toContain("already in a household");
  });

  it("invites by user id, lists the invite on both sides and lets the invitee accept", async () => {
    const { aliceKey, bob, bobKey } = await twoUsers();
    await createHousehold(aliceKey);
    const sent = await invite(aliceKey, { userId: bob.id, expiresInDays: 3 });
    expect(sent).toMatchObject({ status: "open", targetUserId: bob.id });
    expect((await toolData(aliceKey, "list_household_invites")).items.map((item: { id: string }) => item.id)).toEqual([sent.id]);
    expect((await toolData(bobKey, "list_received_household_invites")).items).toMatchObject([{ id: sent.id, householdName: "Home", memberCount: 1 }]);
    const joined = await toolData(bobKey, "accept_household_invite", { id: sent.id, confirm: true });
    expect(joined.household.members).toHaveLength(2);
  });

  it("searches people by part of their username or name and invites one by username", async () => {
    const { alice, aliceKey, bob, bobKey } = await twoUsers();
    await createHousehold(aliceKey);
    mcp.test.ctx.db.update(userTable).set({ username: "bobby", displayName: "Robert Stone" }).where(eq(userTable.id, bob.id)).run();
    const byPrefix = await toolData(aliceKey, "search_household_invitees", { query: "BOB" });
    expect(byPrefix.items).toEqual([{ userId: bob.id, username: "bobby", displayName: "Robert Stone", avatarUrl: null, status: "invitable" }]);
    expect((await toolData(aliceKey, "search_household_invitees", { query: "stone" })).items.map((item: { userId: string }) => item.userId)).toEqual([bob.id]);
    expect((await toolData(aliceKey, "search_household_invitees", { query: "nobody-here" })).items).toEqual([]);
    expect(await toolError(aliceKey, "search_household_invitees", { query: "b" })).toBeString();
    expect((await toolData(aliceKey, "search_household_invitees", { query: alice.username })).items[0]).toMatchObject({ userId: alice.id, status: "member" });
    const sent = await invite(aliceKey, { username: " Bobby " });
    expect(sent).toMatchObject({ status: "open", targetUserId: bob.id, targetUser: { username: "bobby" } });
    expect((await toolData(aliceKey, "search_household_invitees", { query: "bobby" })).items[0].status).toBe("invited");
    expect((await toolData(bobKey, "list_received_household_invites")).items).toMatchObject([{ id: sent.id }]);
    expect(await toolError(aliceKey, "invite_to_household", { username: "nobody-here" })).toContain("User not found");
    expect(await toolError(aliceKey, "invite_to_household", { username: "bob", userId: bob.id })).toContain("not several");
    // An invite by username is exact: the start of one is not enough
    expect(await toolError(aliceKey, "invite_to_household", { username: "bob" })).toContain("User not found");
  });

  it("asks for an explicit confirm before joining", async () => {
    const { aliceKey, bob, bobKey } = await twoUsers();
    await createHousehold(aliceKey);
    const { id } = await invite(aliceKey, { userId: bob.id });
    await toolError(bobKey, "accept_household_invite", { id });
    expect((await toolData(bobKey, "get_household")).household).toBeNull();
  });

  it("declines and revokes invites", async () => {
    const { aliceKey, bob, bobKey } = await twoUsers();
    await createHousehold(aliceKey);
    const declined = await invite(aliceKey, { userId: bob.id });
    await toolData(bobKey, "decline_household_invite", { id: declined.id });
    expect((await toolData(bobKey, "list_received_household_invites")).items).toEqual([]);
    const revoked = await invite(aliceKey, { userId: bob.id });
    await toolData(aliceKey, "revoke_household_invite", { id: revoked.id });
    expect((await toolData(aliceKey, "list_household_invites")).items).toEqual([]);
    expect(await toolError(bobKey, "accept_household_invite", { id: revoked.id, confirm: true })).toContain("not found");
  });

  it("hands over the manager role, then the old manager leaves", async () => {
    const { aliceKey, bob, bobKey } = await sharedHousehold();
    expect(await toolError(aliceKey, "leave_household")).toContain("Hand the manager role");
    const handed = await toolData(aliceKey, "transfer_household_manager", { userId: bob.id });
    expect(handed.household.role).toBe("member");
    await toolData(aliceKey, "leave_household");
    expect((await toolData(aliceKey, "get_household")).household).toBeNull();
    expect((await toolData(bobKey, "get_household")).household).toMatchObject({ role: "manager", members: [{ userId: bob.id }] });
  });

  it("lets the manager remove a member", async () => {
    const { aliceKey, bob, bobKey } = await sharedHousehold();
    const after = await toolData(aliceKey, "remove_household_member", { userId: bob.id });
    expect(after.household.members).toHaveLength(1);
    expect((await toolData(bobKey, "get_household")).household).toBeNull();
  });

  it("keeps the manager-only tools from plain members", async () => {
    const { alice, bobKey } = await sharedHousehold();
    for (const [name, args] of [
      ["remove_household_member", { userId: alice.id }],
      ["transfer_household_manager", { userId: alice.id }],
      ["update_household", { name: "Mine now" }],
      ["invite_to_household", { email: "someone@example.com" }],
      ["list_household_invites", {}],
      ["search_household_invitees", { query: "someone" }],
      ["revoke_household_invite", { id: "some-id" }],
    ] as const) {
      expect(await toolError(bobKey, name, args)).toBe("Only the manager can do this");
    }
  });

  it("never makes an invite link that anyone could use", async () => {
    const { aliceKey } = await twoUsers();
    await createHousehold(aliceKey);
    expect(await toolError(aliceKey, "invite_to_household", {})).toContain("web app only");
  });

  it("does not let anyone act on an invite meant for someone else", async () => {
    const { aliceKey, bob } = await twoUsers();
    const carol = await createTestUser(mcp.test.ctx);
    const carolKey = await mcp.createKey(carol);
    await createHousehold(aliceKey);
    const { id } = await invite(aliceKey, { userId: bob.id });
    expect(await toolError(carolKey, "accept_household_invite", { id, confirm: true })).toContain("not found");
    expect(await toolError(carolKey, "decline_household_invite", { id })).toContain("not found");
    expect((await toolData(carolKey, "list_received_household_invites")).items).toEqual([]);
  });

  it("refuses keys without the household scopes", async () => {
    const { alice } = await mcp.setup();
    const readOnly = await mcp.createKey(alice, ["household:read"]);
    expect((await toolData(readOnly, "get_household")).household).toBeNull();
    expect(await toolError(readOnly, "create_household", { name: "Home" })).toContain("household:write");
    const none = await mcp.createKey(alice, ["recipes:read"]);
    expect(await toolError(none, "get_household")).toContain("household:read");
  });
});
