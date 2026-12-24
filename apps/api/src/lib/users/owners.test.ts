import { deletedUserId } from "@risu/shared/user";
import { deletedUsername } from "@risu/shared/username";
import { describe, expect, it } from "bun:test";
import { linkableUsername, ownerOrFallback, publicAvatarOf } from "./owners";

const anna = { id: "u1", name: "Anna Example", username: "anna", displayName: "Anna" };

describe("ownerOrFallback", () => {
  it("shows the account as it is now", () => {
    expect(ownerOrFallback(anna, "u1", "Old name")).toEqual({ id: "u1", username: "anna", displayName: "Anna" });
  });

  it("shows the kept name of an account that is gone, without a profile to link to", () => {
    expect(ownerOrFallback(undefined, "u1", "Old name")).toEqual({ id: "u1", username: deletedUsername, displayName: "Old name" });
  });
});

describe("linkableUsername", () => {
  it("is null for accounts without a profile: gone ones and the placeholder of deleted ones", () => {
    expect(linkableUsername(anna)).toBe("anna");
    expect(linkableUsername(undefined)).toBeNull();
    expect(linkableUsername({ id: deletedUserId, username: "whatever" })).toBeNull();
    expect(linkableUsername({ id: "u2", username: deletedUsername })).toBeNull();
  });
});

describe("publicAvatarOf", () => {
  it("never passes on the picture of a login provider", () => {
    expect(publicAvatarOf("/api/v1/images/avatars/u1?v=1")).toBe("/api/v1/images/avatars/u1?v=1");
    expect(publicAvatarOf("https://sso.example/me.png")).toBeNull();
    expect(publicAvatarOf(null)).toBeNull();
  });
});
