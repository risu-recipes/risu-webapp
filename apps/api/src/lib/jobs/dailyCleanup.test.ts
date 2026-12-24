import { afterEach, beforeEach, expect, it } from "bun:test";
import { eq } from "drizzle-orm";
import { householdInvites, notifications, oauthClients, oauthGrants, oauthRetiredRefreshTokens, session } from "../../db/schema";
import { createTestUser } from "../../test/authHelpers";
import { createTestContext } from "../../test/createTestContext";
import { createHousehold } from "../../test/householdHelpers";
import { deleteOldRows, keptDays } from "./dailyCleanup";

let test: ReturnType<typeof createTestContext>;

beforeEach(() => {
  test = createTestContext();
});

afterEach(() => {
  test.cleanup();
});

const now = new Date("2026-12-24T12:00:00Z");
const daysAgo = (days: number) => new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
const ids = (rows: { id: string }[]) => rows.map((row) => row.id).sort();

it("deletes what nothing needs any more, and only that", async () => {
  const { db } = test.ctx;
  const user = await createTestUser(test.ctx);
  const own = db.select().from(session).where(eq(session.userId, user.id)).get()!;
  db.update(session).set({ expiresAt: daysAgo(-1) }).run();
  db.insert(session).values({ ...own, id: "expired", token: "expired", expiresAt: daysAgo(1) }).run();

  createHousehold(test.ctx, [user]);
  const invite = (id: string, dates: Partial<typeof householdInvites.$inferInsert>) => ({ id, householdId: "h", tokenHash: id, createdBy: user.id, expiresAt: daysAgo(-7), ...dates });
  const long = keptDays.closedHouseholdInvites + 1;
  db.insert(householdInvites).values([
    invite("open", {}),
    invite("usedLately", { usedAt: daysAgo(3), expiresAt: daysAgo(long) }),
    invite("usedLongAgo", { usedAt: daysAgo(long) }),
    invite("expiredLongAgo", { expiresAt: daysAgo(long) }),
  ]).run();

  const old = daysAgo(keptDays.readNotifications + 1);
  const notification = (id: string, dates: Partial<typeof notifications.$inferInsert>) => ({ id, userId: user.id, kind: "webhook_paused" as const, data: { webhookId: "w", host: "x" }, ...dates });
  db.insert(notifications).values([notification("new", { createdAt: daysAgo(1), readAt: now }), notification("unread", { createdAt: old }), notification("read", { createdAt: old, readAt: old })]).run();

  db.insert(oauthClients).values({ id: "c", name: "AI", redirectUris: [] }).run();
  db.insert(oauthGrants).values({ id: "g", userId: user.id, clientId: "c", scopes: [], accessTokenHash: "a", accessTokenExpiresAt: now, refreshTokenHash: "r", redirectUri: "x" }).run();
  db.insert(oauthRetiredRefreshTokens).values([{ tokenHash: "late", grantId: "g", retiredAt: daysAgo(1) }, { tokenHash: "old", grantId: "g", retiredAt: daysAgo(keptDays.retiredRefreshTokens + 1) }]).run();

  deleteOldRows(test.ctx, now);

  const sessions = ids(db.select().from(session).all());
  expect(sessions).toContain(own.id);
  expect(sessions).not.toContain("expired");
  expect(ids(db.select().from(householdInvites).all())).toEqual(["open", "usedLately"]);
  expect(ids(db.select().from(notifications).all())).toEqual(["new", "unread"]);
  expect(db.select().from(oauthRetiredRefreshTokens).all().map((row) => row.tokenHash)).toEqual(["late"]);
});
