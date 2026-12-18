import { describe, expect, it } from "vitest";
import { inviteBody, validateInviteEmail } from "./inviteForm";

describe("validateInviteEmail", () => {
  it("accepts no address", () => {
    expect(validateInviteEmail("")).toBe("");
    expect(validateInviteEmail("   ")).toBe("");
  });

  it("checks a given address", () => {
    expect(validateInviteEmail("mia@example.com")).toBe("");
    expect(validateInviteEmail("mia")).toBe("Please enter a valid email address");
  });
});

describe("inviteBody", () => {
  it("leaves out an empty address", () => {
    expect(inviteBody("  ", 7)).toEqual({ expiresInDays: 7 });
  });

  it("sends the trimmed address", () => {
    expect(inviteBody(" mia@example.com ", 30)).toEqual({ email: "mia@example.com", expiresInDays: 30 });
  });
});
