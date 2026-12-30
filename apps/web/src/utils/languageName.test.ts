import { afterEach, describe, expect, it } from "vitest";
import { i18n } from "@/i18n/i18n";
import { languageName } from "./languageName";

describe("languageName", () => {
  afterEach(async () => {
    await i18n.changeLanguage("en");
  });

  it("names a language in the app language, without a text of our own for it", async () => {
    expect(["en", "de", "fr"].map(languageName)).toEqual(["English", "German", "French"]);
    await i18n.changeLanguage("de");
    expect(["en", "de", "fr"].map(languageName)).toEqual(["Englisch", "Deutsch", "Französisch"]);
  });

  it("shows a code that is no language as it is", () => {
    expect(languageName("en-12")).toBe("en-12");
  });
});
