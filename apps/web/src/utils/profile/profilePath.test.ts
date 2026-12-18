import { describe, expect, it } from "vitest";
import { profilePath } from "./profilePath";

describe("profilePath", () => {
  it("points to the profile page of the user by username", () => {
    expect(profilePath({ id: "abc123", username: "anna" })).toBe("/u/anna");
  });

  it("has none for deleted accounts", () => {
    expect(profilePath({ id: "deleted-user", username: "deleted-user" })).toBeNull();
    // A saved entry whose owner is gone carries the placeholder's username under the old id
    expect(profilePath({ id: "gone", username: "deleted-user" })).toBeNull();
  });
});
