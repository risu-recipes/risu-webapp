import { describe, expect, it } from "bun:test";
import { healthOf } from "./pool";

const existing = { categories: new Set(["soup", "pasta"]), labels: new Set(["quick"]) };
const rule = (overrides: Partial<Parameters<typeof healthOf>[0]> = {}) => healthOf({ slotIds: ["dinner"], categoryIds: ["soup"], labelId: null, ...overrides }, existing);

describe("healthOf", () => {
  it("is fine while everything the rule names exists", () => {
    expect(rule({ labelId: "quick" })).toEqual({ categoryIds: ["soup"], broken: false, matchNothing: false });
    expect(rule({ categoryIds: [] })).toEqual({ categoryIds: [], broken: false, matchNothing: false });
  });

  it("goes on with the categories that are left", () => {
    expect(rule({ categoryIds: ["soup", "gone"] })).toEqual({ categoryIds: ["soup"], broken: true, matchNothing: false });
  });

  it("matches nothing, instead of everything, once all its categories, its label or its slots are gone", () => {
    expect(rule({ categoryIds: ["gone", "gone too"] })).toEqual({ categoryIds: [], broken: true, matchNothing: true });
    expect(rule({ labelId: "gone" })).toMatchObject({ broken: true, matchNothing: true });
    expect(rule({ slotIds: [] })).toMatchObject({ broken: true, matchNothing: true });
  });
});
