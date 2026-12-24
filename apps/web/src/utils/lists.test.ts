import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { i18n } from "../i18n/i18n";
import { andList, commaList } from "./lists";

describe("lists of names", () => {
  it("joins them with commas, or with and", () => {
    expect(commaList(["eggs", "spinach", "feta"])).toBe("eggs, spinach, feta");
    expect(andList(["salt", "pepper", "oil"])).toBe("salt, pepper and oil");
  });

  describe("in German", () => {
    beforeAll(async () => {
      await i18n.changeLanguage("de");
    });
    afterAll(async () => {
      await i18n.changeLanguage("en");
    });

    it("uses commas only, however many there are, or und", () => {
      expect(commaList(["Spinat", "Feta", "Tomaten"])).toBe("Spinat, Feta, Tomaten");
      expect(andList(["Salz", "Pfeffer", "Öl"])).toBe("Salz, Pfeffer und Öl");
    });
  });
});
