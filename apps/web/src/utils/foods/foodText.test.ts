import { beforeAll, describe, expect, it } from "vitest";
import { i18n } from "../../i18n/i18n";
import { andList, commaList, foodChipName, foodInText, foodsOf } from "./foodText";

const food = (en: string, de: string) => ({ names: { en: { name: en, plural: `${en}s`, spellings: [] }, de: { name: de, plural: `${de}n`, spellings: [] } } });

describe("food names in text", () => {
  beforeAll(async () => {
    await i18n.changeLanguage("en");
  });

  it("uses the plural, lowercase in English and as it is in German", () => {
    expect(foodChipName(food("Egg", "Ei"), "en")).toBe("Eggs");
    expect(foodInText(food("Egg", "Ei"), "en")).toBe("eggs");
    expect(foodInText(food("Zwiebel", "Zwiebel"), "de")).toBe("Zwiebeln");
  });

  it("writes a borrowed name as its own language does", () => {
    const onlyGerman = { names: { de: food("", "Quark").names.de } };
    expect([foodChipName(onlyGerman, "en"), foodInText(onlyGerman, "en")]).toEqual(["Quarkn", "Quarkn"]);
    const onlyEnglish = { names: { en: food("Egg", "").names.en } };
    expect([foodChipName(onlyEnglish, "de"), foodInText(onlyEnglish, "de")]).toEqual(["Eggs", "eggs"]);
  });

  it("finds the foods of ids and skips unknown ones", () => {
    const byId = new Map([["egg", 1], ["feta", 2]]);
    expect(foodsOf(byId, ["feta", "nope", "egg"])).toEqual([2, 1]);
    expect(foodsOf(undefined, ["egg"])).toEqual([]);
  });

  it("joins names with commas, or with and", () => {
    expect(commaList(["eggs", "spinach", "feta"])).toBe("eggs, spinach, feta");
    expect(andList(["salt", "pepper", "oil"])).toBe("salt, pepper and oil");
  });

  it("lists names with commas only in German too, however many there are", async () => {
    await i18n.changeLanguage("de");
    expect(commaList(["Spinat", "Feta", "Tomaten"])).toBe("Spinat, Feta, Tomaten");
    await i18n.changeLanguage("en");
  });
});
