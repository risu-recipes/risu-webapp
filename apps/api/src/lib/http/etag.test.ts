import { describe, expect, it } from "bun:test";
import { contentEtag, etagMatches } from "./etag";

describe("contentEtag", () => {
  it("is quoted, and the same for the same body only", () => {
    expect(contentEtag("a")).toMatch(/^"[0-9a-f]{32}"$/);
    expect(contentEtag("a")).toBe(contentEtag("a"));
    expect(contentEtag("a")).not.toBe(contentEtag("b"));
  });
});

describe("etagMatches", () => {
  const etag = "\"abc\"";

  it("matches the exact tag, its weak form and a star", () => {
    expect(etagMatches("\"abc\"", etag)).toBe(true);
    expect(etagMatches("W/\"abc\"", etag)).toBe(true);
    expect(etagMatches("*", etag)).toBe(true);
  });

  it("finds the tag in a comma list", () => {
    expect(etagMatches("\"old\", W/\"abc\" , \"other\"", etag)).toBe(true);
    expect(etagMatches("\"old\",\"other\"", etag)).toBe(false);
  });

  it("does not match a missing header, another tag or the tag without quotes", () => {
    expect(etagMatches(undefined, etag)).toBe(false);
    expect(etagMatches("", etag)).toBe(false);
    expect(etagMatches("\"abcd\"", etag)).toBe(false);
    expect(etagMatches("abc", etag)).toBe(false);
  });
});
