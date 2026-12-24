import { beforeAll, describe, expect, it } from "vitest";
import { i18n } from "../../i18n/i18n";
import { andList, commaList, foodChipName, foodInText, foodsOf, shortened } from "./foodText";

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

  it("finds the foods of ids and skips unknown ones", () => {
    const byId = new Map([["egg", 1], ["feta", 2]]);
    expect(foodsOf(byId, ["feta", "nope", "egg"])).toEqual([2, 1]);
    expect(foodsOf(undefined, ["egg"])).toEqual([]);
  });

  it("joins names with commas, or with and", () => {
    expect(commaList(["eggs", "spinach", "feta"])).toBe("eggs, spinach, feta");
    expect(andList(["salt", "pepper", "oil"])).toBe("salt, pepper and oil");
  });

  it("shortens long lists, but never to one more", () => {
    expect(shortened(["a", "b", "c", "d", "e", "f"])).toEqual({ names: ["a", "b", "c"], more: 3 });
    expect(shortened(["a", "b", "c", "d"])).toEqual({ names: ["a", "b", "c", "d"], more: 0 });
  });
});
