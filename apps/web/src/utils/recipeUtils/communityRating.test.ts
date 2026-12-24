import { describe, expect, it } from "vitest";
import { communityRating } from "./communityRating";

describe("communityRating", () => {
  it("formats the average and keeps the count", () => {
    expect(communityRating({ average: 4.6, count: 23, mine: null })).toEqual({ stars: "★ 4.6", count: 23 });
  });

  it("is null without ratings", () => {
    expect(communityRating({ average: null, count: 0, mine: null })).toBeNull();
    expect(communityRating(undefined)).toBeNull();
  });
});
