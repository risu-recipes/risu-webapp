import type { TestContext } from "../../test/createTestContext";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { inArray } from "drizzle-orm";
import { householdMembers, households, user as userTable } from "../../db/schema";
import { createTestUser } from "../../test/authHelpers";
import { createTestContext } from "../../test/createTestContext";
import { memberIdsOfHousehold, memberIdsQuery } from "./memberIds";

let test: TestContext;

beforeEach(() => {
  test = createTestContext();
});

afterEach(() => test.cleanup());

describe("household member ids", () => {
  it("lists the members of one household only, as ids and as a subquery", async () => {
    const [a, b, c] = [await createTestUser(test.ctx), await createTestUser(test.ctx), await createTestUser(test.ctx)];
    for (const [id, owner] of [["h1", a.id], ["h2", c.id]] as const) {
      test.ctx.db.insert(households).values({ id, name: id, managerUserId: owner, timezone: "UTC" }).run();
    }
    test.ctx.db.insert(householdMembers).values([{ householdId: "h1", userId: a.id }, { householdId: "h1", userId: b.id }, { householdId: "h2", userId: c.id }]).run();

    expect(memberIdsOfHousehold(test.ctx.db, "h1").sort()).toEqual([a.id, b.id].sort());
    expect(memberIdsOfHousehold(test.ctx.db, "none")).toEqual([]);
    const viaSubquery = test.ctx.db.select({ id: userTable.id }).from(userTable).where(inArray(userTable.id, memberIdsQuery(test.ctx.db, "h2"))).all();
    expect(viaSubquery.map((row) => row.id)).toEqual([c.id]);
  });
});
