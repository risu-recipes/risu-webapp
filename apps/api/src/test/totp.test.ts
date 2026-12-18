import { describe, expect, it } from "bun:test";
import { secretOfUri, totpCode, wrongCode } from "./totp";

// RFC 6238 appendix B: the ASCII secret "12345678901234567890" at T=59 gives 94287082 with 8 digits, so 287082 with 6
const rfcSecret = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";

describe("totpCode", () => {
  it("matches the RFC 6238 test vectors", () => {
    expect(totpCode(rfcSecret, 59_000)).toBe("287082");
    expect(totpCode(rfcSecret, 1_111_111_109_000)).toBe("081804");
  });
});

describe("helpers", () => {
  it("reads the secret out of the URI", () => {
    expect(secretOfUri(`otpauth://totp/App:a%40b.c?secret=${rfcSecret}&issuer=App`)).toBe(rfcSecret);
  });

  it("makes a wrong code that is not the current one", () => {
    expect(wrongCode(rfcSecret)).not.toBe(totpCode(rfcSecret));
  });
});
