import { describe, expect, it } from "vitest";
import { backupCodesText, groupSecret, totpSecretOf } from "./twoFactorSetup";

describe("totpSecretOf", () => {
  it("reads the secret from the link", () => {
    expect(totpSecretOf("otpauth://totp/Kitchen:ada%40example.com?secret=JBSWY3DPEHPK3PXP&issuer=Kitchen")).toBe("JBSWY3DPEHPK3PXP");
  });

  it("gives an empty text for a link without a secret or something else", () => {
    expect(totpSecretOf("otpauth://totp/x")).toBe("");
    expect(totpSecretOf("not a link")).toBe("");
  });
});

describe("groupSecret", () => {
  it("groups by four", () => {
    expect(groupSecret("JBSWY3DPEHPK3PXP")).toBe("JBSW Y3DP EHPK 3PXP");
    expect(groupSecret("ABCDEFGHI")).toBe("ABCD EFGH I");
  });

  it("does not leave a space at the end", () => {
    expect(groupSecret("ABCD")).toBe("ABCD");
  });
});

describe("backupCodesText", () => {
  it("puts one code on each line", () => {
    expect(backupCodesText(["aaaaa-bbbbb", "ccccc-ddddd"])).toBe("aaaaa-bbbbb\nccccc-ddddd\n");
  });
});
