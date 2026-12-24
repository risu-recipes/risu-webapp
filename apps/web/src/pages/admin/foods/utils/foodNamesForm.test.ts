import type { FoodNames } from "@risu/shared/foods/foodData";
import { describe, expect, it } from "vitest";
import { emptyNames, hasName, lacksName, languageOrder, namesSummary, takenNames, withNames, withSpelling } from "./foodNamesForm";

const named = (name: string, plural = "", ...spellings: string[]): FoodNames => ({ name, plural, spellings });

describe("foodNamesForm", () => {
  it("adds a spelling once, whatever its case", () => {
    expect(withSpelling(["scallion"], " Spring onion ")).toEqual(["scallion", "Spring onion"]);
    expect(withSpelling(["scallion"], "Scallion")).toEqual(["scallion"]);
    // Compared as the server does: accents and spaces aside
    expect(withSpelling(["jalapeño"], "Jalapeno")).toEqual(["jalapeño"]);
    expect(withSpelling(["spring onion"], "spring  onion")).toEqual(["spring onion"]);
    expect(withSpelling(["scallion"], "  ")).toEqual(["scallion"]);
  });

  it("leaves a language out once its fields are emptied", () => {
    const names = withNames({ en: named("Kale") }, "de", named("Grünkohl"));
    expect(names).toEqual({ en: named("Kale"), de: named("Grünkohl") });
    expect(withNames(names, "de", named("  ", "", " "))).toEqual({ en: named("Kale") });
    expect([hasName(names), hasName({}), hasName({ de: named(" ") })]).toEqual([true, false, false]);
  });

  it("knows names that lack the one they belong to", () => {
    expect([lacksName(named("", "Kales")), lacksName(named(" ", "", "Borecole")), lacksName(emptyNames()), lacksName(named("Kale"))]).toEqual([true, true, false, false]);
  });

  it("puts the app language first, then the translated ones", () => {
    const nameOf = (code: string) => ({ en: "English", de: "German" })[code] ?? code;
    expect(languageOrder({ en: named("Kale") }, "de", nameOf)).toEqual(["de", "en"]);
    expect(languageOrder({ de: named("Grünkohl") }, "en", nameOf)).toEqual(["en", "de"]);
  });

  it("sums a language up as the name with a plural that differs, and how many spellings there are", () => {
    expect(namesSummary(named("Onion", "Onions", "brown onion", "white onion"))).toEqual({ shown: "Onion, Onions", more: 2 });
    expect(namesSummary(named("Garlic", "Garlic"))).toEqual({ shown: "Garlic", more: 0 });
  });

  it("finds the taken names in what was sent", () => {
    const sent = { en: named("Kale", "", "Borecole"), de: named("Kohl", "Kohle") };
    const issue = (...path: (string | number)[]) => ({ path: ["names", ...path], message: "" });
    expect(takenNames([issue("en", "spellings", 0), issue("de", "plural"), issue("de", "name")], sent)).toEqual({ en: { field: "spellings", name: "Borecole" }, de: { field: "plural", name: "Kohle" } });
    // The server took the name for the missing plural
    expect(takenNames([issue("en", "plural")], sent)).toEqual({ en: { field: "name", name: "Kale" } });
    expect(takenNames([issue("xx", "name"), { path: ["parent"], message: "" }], sent)).toEqual({});
  });
});
