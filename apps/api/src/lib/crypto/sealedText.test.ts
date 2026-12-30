import { describe, expect, it } from "bun:test";
import { seal, unseal } from "./sealedText";

const secret = "a".repeat(40);

describe("sealed text", () => {
  it("round-trips and uses a fresh iv each time", () => {
    const first = seal(secret, "calendar-feed", "tok-en_1");
    expect(unseal(secret, "calendar-feed", first)).toBe("tok-en_1");
    expect(seal(secret, "calendar-feed", "tok-en_1")).not.toBe(first);
    expect(first).not.toContain("tok-en_1");
  });

  it("cannot be read with another secret or when damaged", () => {
    const stored = seal(secret, "calendar-feed", "token");
    expect(unseal("b".repeat(40), "calendar-feed", stored)).toBeNull();
    expect(unseal(secret, "calendar-feed", `${stored.slice(0, -2)}AA`)).toBeNull();
    expect(unseal(secret, "calendar-feed", "")).toBeNull();
  });

  it("opens only for the purpose it was sealed for", () => {
    const stored = seal(secret, "ai-key", "sk-1");
    expect(unseal(secret, "ai-key", stored)).toBe("sk-1");
    expect(unseal(secret, "calendar-feed", stored)).toBeNull();
  });
});
