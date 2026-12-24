import { describe, expect, it } from "vitest";
import { profilePatch, validateProfile } from "./profileForm";

describe("validateProfile", () => {
  it("allows 50 characters of name and 300 of bio", () => {
    expect(validateProfile("a".repeat(50), "b".repeat(300))).toEqual({ displayName: "", bio: "" });
    expect(validateProfile("a".repeat(51), "b".repeat(301))).toEqual({ displayName: "tooLong", bio: "tooLong" });
  });

  it("measures without surrounding spaces", () => {
    expect(validateProfile(` ${"a".repeat(50)} `, "")).toEqual({ displayName: "", bio: "" });
  });
});

describe("profilePatch", () => {
  const saved = { displayName: "Ada", bio: null };

  it("is null when nothing changed", () => {
    expect(profilePatch(saved, "Ada ", "")).toBeNull();
  });

  it("holds a changed username in lower case, and leaves out the same one", () => {
    const withUsername = { ...saved, username: "ada" };
    expect(profilePatch(withUsername, "Ada", "", " ADA ")).toBeNull();
    expect(profilePatch(withUsername, "Ada", "", "Ada_L")).toEqual({ username: "ada_l" });
  });

  it("holds the changed fields, an empty text clears", () => {
    expect(profilePatch(saved, "", "Loves soup")).toEqual({ displayName: "", bio: "Loves soup" });
    expect(profilePatch(saved, "Ada", "Hi")).toEqual({ bio: "Hi" });
  });
});
