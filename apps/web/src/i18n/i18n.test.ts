import { afterEach, describe, expect, it } from "vitest";
import { i18n } from "./i18n";

describe("i18n", () => {
  afterEach(async () => {
    await i18n.changeLanguage("en");
  });

  it("keeps only English in the bundle and loads German the first time it is used", async () => {
    expect(i18n.hasResourceBundle("en", "common")).toBe(true);
    expect(i18n.hasResourceBundle("de", "common")).toBe(false);
    await i18n.changeLanguage("de");
    expect(i18n.hasResourceBundle("de", "settings")).toBe(true);
    expect(i18n.t("actions.cancel")).toBe("Abbrechen");
    expect(document.documentElement.lang).toBe("de");
  });
});
