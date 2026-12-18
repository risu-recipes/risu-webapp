import { deletedUserId } from "@risu/shared/user";
import { afterEach, describe, expect, it } from "vitest";
import { i18n } from "../i18n/i18n";
import { ownerName } from "./ownerName";

describe("ownerName", () => {
  afterEach(async () => {
    await i18n.changeLanguage("en");
  });

  it("keeps the name of a real account", () => {
    expect(ownerName("u1", "Anna")).toBe("Anna");
    expect(ownerName(null, "Anna")).toBe("Anna");
  });

  it("translates the placeholder of deleted accounts, whatever name the server stored", async () => {
    expect(ownerName(deletedUserId, "Deleted user")).toBe("Deleted user");
    await i18n.changeLanguage("de");
    expect(ownerName(deletedUserId, "Deleted user")).toBe("Gelöschter Nutzer");
  });
});
