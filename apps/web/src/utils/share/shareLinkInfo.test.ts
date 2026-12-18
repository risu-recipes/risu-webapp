import { describe, expect, it } from "vitest";
import { shareLinkBody, shareLinkTiming } from "./shareLinkInfo";

describe("shareLinkBody", () => {
  it("sends no expiry for a link that stays valid", () => {
    expect(shareLinkBody(0)).toEqual({});
  });

  it("sends the number of days", () => {
    expect(shareLinkBody(30)).toEqual({ expiresInDays: 30 });
  });
});

describe("shareLinkTiming", () => {
  it("has no end without an expiry", () => {
    expect(shareLinkTiming({ expiresAt: null, expired: false })).toEqual({ kind: "never" });
  });

  it("tells an expiry that lies ahead from one that has passed", () => {
    expect(shareLinkTiming({ expiresAt: "2027-01-01T00:00:00.000Z", expired: false })).toEqual({ kind: "expires", iso: "2027-01-01T00:00:00.000Z" });
    expect(shareLinkTiming({ expiresAt: "2026-01-01T00:00:00.000Z", expired: true })).toEqual({ kind: "expired", iso: "2026-01-01T00:00:00.000Z" });
  });
});
