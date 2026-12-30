import { describe, expect, it } from "vitest";
import { fitsAsFoodName, foodInputSchema, foodSpellingInputSchema, maxFoodNameLength } from "./foodApi";
import { foodListProblems, foodSchema } from "./foodData";

describe("the input of a food", () => {
  it("needs only one name, and leaves out the languages without one", () => {
    const input = foodInputSchema.parse({ names: { de: { name: "Gochujang", spellings: ["Chilipaste", "chilipaste", ""] } } });
    expect(input.names).toEqual({
      de: { name: "Gochujang", plural: "Gochujang", spellings: ["Chilipaste"] },
    });
    expect(input.aisle).toBe("other");
    expect(input.contains).toBeNull();
    expect(input.nutrition).toBeNull();
  });

  it("drops a spelling that differs from another only in accents, case or spaces", () => {
    const input = foodInputSchema.parse({ names: { en: { name: "Crème fraîche", spellings: ["Creme fraiche", "creme  fraiche", "Sour cream"] } } });
    expect(input.names.en?.spellings).toEqual(["Creme fraiche", "Sour cream"]);
  });

  it("keeps what a food contains once each and in one order, and tells none of them from not checked", () => {
    const parse = (contains: unknown) => foodInputSchema.safeParse({ names: { en: { name: "Bread" } }, contains });
    expect(parse(["milk", "gluten", "milk"]).data?.contains).toEqual(["gluten", "milk"]);
    expect(parse([]).data?.contains).toEqual([]);
    expect(parse(null).data?.contains).toBeNull();
    expect(parse(["cheese"]).success).toBe(false);
  });

  it("refuses a food without any name", () => {
    expect(foodInputSchema.safeParse({ names: { en: { name: " " } } }).success).toBe(false);
    expect(foodInputSchema.safeParse({ names: {} }).success).toBe(false);
  });

  it("refuses a plural or spellings without a name in their language, and says which language", () => {
    const { error } = foodInputSchema.safeParse({ names: { en: { name: "Kale" }, de: { spellings: ["Grünkohl"] } } });
    expect(error?.issues.map((issue) => issue.path)).toEqual([["names", "de", "name"]]);
  });

  it("tells which ingredient names fit as a spelling, as the spelling schema takes them", () => {
    const longest = "x".repeat(maxFoodNameLength);
    const tooLong = `${longest}x`;
    expect([fitsAsFoodName(longest), fitsAsFoodName(` ${longest} `), fitsAsFoodName(tooLong)]).toEqual([true, true, false]);
    expect(foodSpellingInputSchema.safeParse({ language: "en", spelling: longest }).success).toBe(true);
    expect(foodSpellingInputSchema.safeParse({ language: "en", spelling: tooLong }).success).toBe(false);
  });
});

describe("the checks across foods", () => {
  const food = (id: string, en: string, parent: string | null = null) => foodSchema.parse({ id, names: { en: { name: en, plural: `${en}s` }, de: { name: `${en} de`, plural: `${en} de` } }, parent });

  it("finds repeated names, ambiguous names, missing parents and deep trees", () => {
    expect(foodListProblems([food("a", "Onion"), food("b", "onion")])).toEqual(expect.arrayContaining([expect.stringContaining("\"onion\" (en)")]));
    expect(foodListProblems([food("a", "Crème"), food("b", "Creme")])).toEqual(expect.arrayContaining([expect.stringContaining("\"creme\" (en)")]));
    expect(foodListProblems([food("a", "Pepper")], { en: ["pepper"] })).toEqual([expect.stringContaining("ambiguous")]);
    expect(foodListProblems([food("a", "A", "missing")])).toEqual(["Parent missing of a does not exist"]);
    expect(foodListProblems([food("a", "A"), food("b", "B", "a"), food("c", "C", "b"), food("d", "D", "c")])).toEqual(["d is more than two levels deep"]);
    expect(foodListProblems([food("a", "A"), food("b", "B", "a")])).toEqual([]);
    expect(foodListProblems([food("a", "A")], { en: ["pepper"] }, { en: { pepper: { spice: "a" } } })).toEqual([]);
    expect(foodListProblems([food("a", "A")], {}, { en: { pepper: { spice: "a" } } })).toEqual(["Hint \"pepper\" (en) is not in ambiguous"]);
    expect(foodListProblems([food("a", "A")], { en: ["pepper"] }, { en: { pepper: { count: "b" } } })).toEqual(["Hint \"pepper\" (en) names b, which does not exist"]);
  });

  it("refuses none as an id", () => {
    expect(foodSchema.safeParse({ id: "none", names: { en: { name: "A", plural: "A" }, de: { name: "A", plural: "A" } } }).success).toBe(false);
  });
});
