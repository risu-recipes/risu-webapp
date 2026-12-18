import { describe, expect, it } from "vitest";
import { i18n } from "../../i18n/i18n";
import { oidcErrorKey } from "./oidcErrorKey";

describe("oidcErrorKey", () => {
  it("knows the reasons Better Auth and our sign-up rules give", () => {
    expect(i18n.t(oidcErrorKey("account_not_linked"))).toContain("already has an account");
    expect(i18n.t(oidcErrorKey("signup_disabled"))).toContain("no account");
    expect(i18n.t(oidcErrorKey("INVITE_REQUIRED"))).toBe("Registration is closed, or you need a valid invite to sign up");
    expect(i18n.t(oidcErrorKey("access_denied"))).toContain("cancelled");
  });

  it("gives anything else a general message", () => {
    expect(oidcErrorKey("unable_to_create_user")).toBe("auth:oidcErrors.failed");
    expect(oidcErrorKey("constructor")).toBe("auth:oidcErrors.failed");
  });
});
