import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { eq } from "drizzle-orm";
import { apiKeys } from "../../db/schema";
import { createTestUser } from "../../test/authHelpers";
import { createTestContext } from "../../test/createTestContext";
import { authenticateKey, bearerKeyOf, createApiKey, lastUsedThrottleMs, listApiKeys, oauthTokenPrefixes, revokeApiKey } from "./apiKeys";

let test: ReturnType<typeof createTestContext>;

beforeEach(() => {
  test = createTestContext();
});

afterEach(() => {
  test.cleanup();
});

const input = { name: "Script", scopes: ["recipes:read" as const], expiresAt: null };

describe("createApiKey", () => {
  it("returns a risu_ secret once and stores only its hash and a visible prefix", async () => {
    const { id } = await createTestUser(test.ctx);
    const { key, secret } = createApiKey(test.ctx.db, id, input);
    expect(secret).toStartWith("risu_");
    expect(secret.length).toBeGreaterThan(40);
    expect(key.prefix).toBe(secret.slice(0, 13));
    const row = test.ctx.db.select().from(apiKeys).where(eq(apiKeys.id, key.id)).get()!;
    expect(row.keyHash).not.toContain(secret);
    expect(JSON.stringify(row)).not.toContain(secret);
    expect(JSON.stringify(listApiKeys(test.ctx.db, id))).not.toContain(secret);
  });
});

describe("createApiKey and token prefixes", () => {
  it("draws again when a secret would start like the token of a connected AI", async () => {
    const { id } = await createTestUser(test.ctx);
    const draws = ["at_first", "rt_second", "ok_third"];
    const { secret } = createApiKey(test.ctx.db, id, input, () => draws.shift()!);
    expect(secret).toBe("risu_ok_third");
    expect(Object.values(oauthTokenPrefixes).some((prefix) => secret.startsWith(prefix))).toBe(false);
  });
});

describe("authenticateKey", () => {
  it("finds the user, ignores unknown and expired keys", async () => {
    const user = await createTestUser(test.ctx);
    const { secret, key } = createApiKey(test.ctx.db, user.id, { ...input, expiresAt: new Date(Date.now() + 3_600_000).toISOString() });
    expect(authenticateKey(test.ctx.db, secret)?.user.id).toBe(user.id);
    expect(authenticateKey(test.ctx.db, `${secret}x`)).toBeNull();
    expect(authenticateKey(test.ctx.db, secret, new Date(Date.now() + 2 * 3_600_000))).toBeNull();
    expect(revokeApiKey(test.ctx.db, user.id, key.id)).toBe(true);
    expect(authenticateKey(test.ctx.db, secret)).toBeNull();
  });

  it("writes lastUsedAt at most once per throttle window", async () => {
    const user = await createTestUser(test.ctx);
    const { secret, key } = createApiKey(test.ctx.db, user.id, input);
    const first = new Date();
    authenticateKey(test.ctx.db, secret, first);
    authenticateKey(test.ctx.db, secret, new Date(first.getTime() + 1000));
    const lastUsed = () => test.ctx.db.select().from(apiKeys).where(eq(apiKeys.id, key.id)).get()!.lastUsedAt!.getTime();
    expect(lastUsed()).toBe(first.getTime());
    const later = new Date(first.getTime() + lastUsedThrottleMs);
    authenticateKey(test.ctx.db, secret, later);
    expect(lastUsed()).toBe(later.getTime());
  });
});

describe("revokeApiKey", () => {
  it("only deletes keys of the given user", async () => {
    const owner = await createTestUser(test.ctx);
    const other = await createTestUser(test.ctx);
    const { key } = createApiKey(test.ctx.db, owner.id, input);
    expect(revokeApiKey(test.ctx.db, other.id, key.id)).toBe(false);
    expect(listApiKeys(test.ctx.db, owner.id)).toHaveLength(1);
  });
});

describe("bearerKeyOf", () => {
  it("only takes bearer tokens that start with risu_", () => {
    expect(bearerKeyOf(new Headers({ authorization: "Bearer risu_abc" }))).toBe("risu_abc");
    expect(bearerKeyOf(new Headers({ authorization: "bearer risu_abc" }))).toBe("risu_abc");
    expect(bearerKeyOf(new Headers({ authorization: "Bearer other" }))).toBeNull();
    expect(bearerKeyOf(new Headers({ authorization: "Basic risu_abc" }))).toBeNull();
    expect(bearerKeyOf(new Headers())).toBeNull();
  });
});
