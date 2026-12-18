import { describe, expect, it } from "vitest";
import { i18n } from "../../../i18n/i18n";
import { linkErrorKey } from "./linkErrorKey";

describe("linkErrorKey", () => {
  it("has a message for each link failure Better Auth reports", () => {
    for (const code of ["email_does_not_match", "account_already_linked_to_different_user", "unable_to_link_account", "access_denied"]) {
      expect(i18n.exists(linkErrorKey(code), { lng: "en" })).toBe(true);
      expect(i18n.exists(linkErrorKey(code), { lng: "de" })).toBe(true);
    }
  });

  it("falls back to a general message", () => {
    expect(linkErrorKey("something_new")).toBe("settings:linked.errors.failed");
    expect(linkErrorKey("toString")).toBe("settings:linked.errors.failed");
  });
});
