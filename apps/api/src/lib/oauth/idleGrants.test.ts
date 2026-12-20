import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { oauthClients, oauthGrants } from "../../db/schema";
import { createTestUser } from "../../test/authHelpers";
import { createTestContext } from "../../test/createTestContext";
import { hashToken } from "../invites/invites";
import { deleteIdleGrants, grantIdleDays, listGrants } from "./grants";

const day = 24 * 60 * 60 * 1000;
const now = new Date("2026-12-19T12:00:00Z");
let test: ReturnType<typeof createTestContext>;

beforeEach(() => {
  test = createTestContext();
  test.ctx.db.insert(oauthClients).values({ id: "c1", name: "Claude", redirectUris: ["https://claude.ai/cb"] }).run();
});

afterEach(() => {
  test.cleanup();
});

async function addGrant(name: string, times: { createdAt: Date; lastUsedAt: Date | null }) {
  const { id } = await createTestUser(test.ctx, { email: `${name}@example.com` });
  test.ctx.db
    .insert(oauthGrants)
    .values({ userId: id, clientId: "c1", scopes: ["recipes:read"], accessTokenHash: hashToken(`at_${name}`), accessTokenExpiresAt: now, refreshTokenHash: hashToken(`rt_${name}`), redirectUri: "https://claude.ai/cb", ...times })
    .run();
  return id;
}

describe("deleteIdleGrants", () => {
  it("deletes grants unused for 180 days and keeps the others", async () => {
    expect(grantIdleDays).toBe(180);
    const old = new Date(now.getTime() - 200 * day);
    const idle = await addGrant("idle", { createdAt: old, lastUsedAt: new Date(now.getTime() - 181 * day) });
    const used = await addGrant("used", { createdAt: old, lastUsedAt: new Date(now.getTime() - 10 * day) });
    const fresh = await addGrant("fresh", { createdAt: new Date(now.getTime() - 5 * day), lastUsedAt: null });
    const neverUsed = await addGrant("never", { createdAt: new Date(now.getTime() - 181 * day), lastUsedAt: null });

    expect(deleteIdleGrants(test.ctx, now)).toBe(2);
    expect(listGrants(test.ctx, idle, now)).toHaveLength(0);
    expect(listGrants(test.ctx, neverUsed, now)).toHaveLength(0);
    expect(listGrants(test.ctx, used, now)).toHaveLength(1);
    expect(listGrants(test.ctx, fresh, now)).toHaveLength(1);
    expect(test.logs.filter((entry) => entry.message === "MCP access ended after being unused")).toHaveLength(2);
  });

  it("keeps a grant on its 180th day and does nothing when there is nothing to delete", async () => {
    const edge = await addGrant("edge", { createdAt: new Date(now.getTime() - 300 * day), lastUsedAt: new Date(now.getTime() - 179 * day) });
    expect(deleteIdleGrants(test.ctx, now)).toBe(0);
    expect(listGrants(test.ctx, edge, now)).toHaveLength(1);
  });
});
