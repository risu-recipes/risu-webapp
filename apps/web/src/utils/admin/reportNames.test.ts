import type { AdminReportGroup } from "@risu/shared/report";
import { deletedUserId } from "@risu/shared/user";
import { afterEach, describe, expect, it } from "vitest";
import { i18n } from "../../i18n/i18n";
import { reportOwnerName, reportTitle } from "./reportNames";

const group = (patch: Partial<AdminReportGroup> = {}) => ({ targetType: "recipe" as const, title: "Plum cake", owner: { id: "u1", username: "mia", displayName: "Mia" }, ...patch });
const gone = { id: deletedUserId, username: "deleted-user", displayName: "Deleted user" };

describe("reportNames", () => {
  afterEach(async () => {
    await i18n.changeLanguage("en");
  });

  it("keeps the names of targets and owners that exist", () => {
    expect(reportOwnerName(group())).toBe("Mia");
    expect(reportTitle(group())).toBe("Plum cake");
    expect(reportTitle(group({ targetType: "user", title: "Spam Sam", owner: { id: "u7", username: "spam-sam", displayName: "Spam Sam" } }))).toBe("Spam Sam");
  });

  it("translates a deleted owner, and a reported user whose account is gone", async () => {
    await i18n.changeLanguage("de");
    expect(reportOwnerName(group({ owner: gone }))).toBe("Gelöschter Nutzer");
    expect(reportTitle(group({ owner: gone }))).toBe("Plum cake");
    expect(reportTitle(group({ targetType: "user", title: "Deleted user", owner: gone }))).toBe("Gelöschter Nutzer");
  });
});
