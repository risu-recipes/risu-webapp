import { describe, expect, it } from "vitest";
import { reportActions, reportTargetLinkKey, reportTargetPath } from "./reportActions";

const owner = { id: "u1", username: "mia", displayName: "Mia" };

describe("reportActions", () => {
  it("offers everything for an open public recipe", () => {
    expect(reportActions({ status: "open", available: true, targetType: "recipe", owner })).toEqual(["make-private", "resolve", "dismiss", "suspend-owner"]);
  });

  it("cannot make a user private", () => {
    expect(reportActions({ status: "open", available: true, targetType: "user", owner })).toEqual(["resolve", "dismiss", "suspend-owner"]);
  });

  it("cannot suspend the placeholder of deleted users", () => {
    const placeholder = { id: "deleted-user", username: "deleted-user", displayName: "Deleted user" };
    expect(reportActions({ status: "open", available: true, targetType: "recipe", owner: placeholder })).toEqual(["make-private", "resolve", "dismiss"]);
  });

  it("still lets an admin suspend the owner of a recipe or collection that was made private", () => {
    expect(reportActions({ status: "open", available: false, targetType: "recipe", owner })).toEqual(["resolve", "dismiss", "suspend-owner"]);
    expect(reportActions({ status: "open", available: false, targetType: "collection", owner })).toEqual(["resolve", "dismiss", "suspend-owner"]);
  });

  it("only closes a user who is gone or suspended, and content of the placeholder account", () => {
    const placeholder = { id: "deleted-user", username: "deleted-user", displayName: "Deleted user" };
    expect(reportActions({ status: "open", available: false, targetType: "user", owner })).toEqual(["resolve", "dismiss"]);
    expect(reportActions({ status: "open", available: false, targetType: "recipe", owner: placeholder })).toEqual(["resolve", "dismiss"]);
  });

  it("has nothing for closed reports", () => {
    expect(reportActions({ status: "resolved", available: true, targetType: "recipe", owner })).toEqual([]);
  });
});

describe("reportTargetPath", () => {
  it("links available recipes, collections and users", () => {
    expect(reportTargetPath({ targetType: "recipe", targetId: "r 1", available: true, owner })).toBe("/recipe/r%201");
    expect(reportTargetPath({ targetType: "recipe", targetId: "r1", available: false, owner })).toBeNull();
    expect(reportTargetPath({ targetType: "user", targetId: "u1", available: true, owner })).toBe("/u/mia");
    expect(reportTargetPath({ targetType: "user", targetId: "u1", available: false, owner })).toBeNull();
    expect(reportTargetPath({ targetType: "collection", targetId: "c 1", available: true, owner })).toBe("/collections/c%201");
    expect(reportTargetPath({ targetType: "collection", targetId: "c1", available: false, owner })).toBeNull();
  });

  it("names the link after the target", () => {
    expect(reportTargetLinkKey("recipe")).toBe("reports.openRecipe");
    expect(reportTargetLinkKey("collection")).toBe("reports.openCollection");
    expect(reportTargetLinkKey("user")).toBe("reports.openProfile");
  });
});
