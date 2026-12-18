import { describe, expect, it } from "bun:test";
import { decryptToken, encryptToken } from "./feedToken";

const secret = "a".repeat(40);

describe("feed token encryption", () => {
  it("round-trips and uses a fresh iv each time", () => {
    const first = encryptToken(secret, "tok-en_1");
    expect(decryptToken(secret, first)).toBe("tok-en_1");
    expect(encryptToken(secret, "tok-en_1")).not.toBe(first);
    expect(first).not.toContain("tok-en_1");
  });

  it("cannot be read with another secret or when damaged", () => {
    const stored = encryptToken(secret, "token");
    expect(decryptToken("b".repeat(40), stored)).toBeNull();
    expect(decryptToken(secret, `${stored.slice(0, -2)}AA`)).toBeNull();
    expect(decryptToken(secret, "")).toBeNull();
  });
});
