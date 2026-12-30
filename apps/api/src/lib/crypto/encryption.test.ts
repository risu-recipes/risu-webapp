import { describe, expect, it } from "bun:test";
import { decrypt, encrypt } from "./encryption";

const secret = "a".repeat(40);

describe("encryption", () => {
  it("round-trips and uses a fresh iv each time", () => {
    const first = encrypt(secret, "calendar-feed", "tok-en_1");
    expect(decrypt(secret, "calendar-feed", first)).toBe("tok-en_1");
    expect(encrypt(secret, "calendar-feed", "tok-en_1")).not.toBe(first);
    expect(first).not.toContain("tok-en_1");
  });

  it("cannot be read with another secret or when damaged", () => {
    const stored = encrypt(secret, "calendar-feed", "token");
    expect(decrypt("b".repeat(40), "calendar-feed", stored)).toBeNull();
    expect(decrypt(secret, "calendar-feed", `${stored.slice(0, -2)}AA`)).toBeNull();
    expect(decrypt(secret, "calendar-feed", "")).toBeNull();
  });

  it("still reads calendar links stored by older versions", () => {
    expect(decrypt(secret, "calendar-feed", "bu1nIgY8RLFyhKQHodSpMKF2tBq8WCJ9Deck6zjzdj232XKO")).toBe("tok-en_1");
  });

  it("cannot be read for another purpose", () => {
    expect(decrypt(secret, "source-api-key", encrypt(secret, "calendar-feed", "token"))).toBeNull();
  });
});
