import { describe, expect, it } from "vitest";
import { inviteDate } from "./inviteStatus";

const dates = { expiresAt: "2027-01-10T00:00:00Z", usedAt: "2027-01-05T00:00:00Z", revokedAt: "2027-01-06T00:00:00Z" };

describe("inviteDate", () => {
  it("names the date that matters for the status", () => {
    expect(inviteDate({ status: "open", ...dates })).toEqual({ kind: "expiresOn", iso: dates.expiresAt });
    expect(inviteDate({ status: "expired", ...dates })).toEqual({ kind: "expiresOn", iso: dates.expiresAt });
    expect(inviteDate({ status: "used", ...dates })).toEqual({ kind: "usedOn", iso: dates.usedAt });
    expect(inviteDate({ status: "revoked", ...dates })).toEqual({ kind: "revokedOn", iso: dates.revokedAt });
  });

  it("falls back to the expiry when the date is missing", () => {
    expect(inviteDate({ status: "used", ...dates, usedAt: null }).kind).toBe("expiresOn");
  });
});
