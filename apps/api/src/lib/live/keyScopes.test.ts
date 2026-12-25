import type { LiveEvent, LiveResource } from "@risu/shared/live";
import { householdTopic, instanceTopic, userTopic } from "@risu/shared/live";
import { describe, expect, it } from "bun:test";
import { keyMaySee, topicsForKey } from "./keyScopes";

const changed = (resource: LiveResource, extra: Record<string, unknown> = {}): LiveEvent => ({ id: "1", topic: "user:u1", type: "changed", payload: { resource, ...extra } });

describe("keyMaySee", () => {
  it("passes only changes of resources the key may read", () => {
    const shopping = ["shopping_list:read"] as const;
    expect(keyMaySee(shopping, changed("shoppingList", { version: 2 }))).toBe(true);
    for (const resource of ["recipe", "collection", "mealPlan", "household", "householdMembership", "householdInvites", "categories", "labels"] as const) {
      expect(keyMaySee(shopping, changed(resource)), resource).toBe(false);
    }
  });

  it("keeps the unread count to keys with notifications:read", () => {
    const event = changed("notifications", { unread: 3 });
    expect(keyMaySee(["recipes:read"], event)).toBe(false);
    expect(keyMaySee(["notifications:read"], event)).toBe(true);
  });

  it("needs the read scope: a write scope is not enough", () => {
    expect(keyMaySee(["recipes:write"], changed("recipe"))).toBe(false);
    expect(keyMaySee(["recipes:read"], changed("recipe"))).toBe(true);
    expect(keyMaySee(["recipes:read"], changed("categories"))).toBe(true);
  });

  it("never passes a resource it does not know", () => {
    expect(keyMaySee(["recipes:read", "shopping_list:read", "meal_plan:read", "household:read", "profile:read", "notifications:read", "admin:read"], changed("somethingNew" as LiveResource))).toBe(false);
  });

  it("passes the hello", () => {
    expect(keyMaySee(["shopping_list:read"], { id: "0", topic: "user:u1", type: "hello", payload: { topics: [], version: "1.0.0", restoredAt: null } })).toBe(true);
  });
});

describe("topicsForKey", () => {
  const all = [userTopic("u1"), householdTopic("h1"), instanceTopic];

  it("keeps the instance topic for recipes:read only", () => {
    expect(topicsForKey(["shopping_list:read"], all)).toEqual([userTopic("u1"), householdTopic("h1")]);
    expect(topicsForKey(["recipes:read"], all)).toEqual(all);
  });

  it("leaves nothing for keys that read none of what the stream carries", () => {
    expect(topicsForKey(["profile:read", "admin:read", "share_links:read"], all)).toEqual([]);
  });
});
