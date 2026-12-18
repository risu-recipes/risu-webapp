import { describe, expect, it } from "vitest";
import { ApiRequestError } from "../../api/client";
import { banDetailsOf, BannedUserError, banOfError } from "./banDetails";

describe("banDetailsOf", () => {
  it("reads the reason and end date of the refusal", () => {
    expect(banDetailsOf({ banReason: "spam", banExpires: "2027-01-12T10:00:00.000Z" })).toEqual({ reason: "spam", expiresAt: "2027-01-12T10:00:00.000Z" });
  });

  it("treats missing, empty or broken values as not set", () => {
    expect(banDetailsOf({})).toEqual({ reason: null, expiresAt: null });
    expect(banDetailsOf({ banReason: "", banExpires: "soon" })).toEqual({ reason: null, expiresAt: null });
  });
});

describe("banOfError", () => {
  it("gives the details of a banned sign-in only", () => {
    const ban = { reason: "spam", expiresAt: null };
    expect(banOfError(new BannedUserError("suspended", ban))).toEqual(ban);
    expect(banOfError(new ApiRequestError(403, "BANNED_USER", "suspended"))).toBeUndefined();
    expect(banOfError(new Error("x"))).toBeUndefined();
  });
});
