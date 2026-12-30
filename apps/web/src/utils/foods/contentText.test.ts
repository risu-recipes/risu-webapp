import { afterEach, describe, expect, it } from "vitest";
import { i18n } from "@/i18n/i18n";
import { contentName, contentsInText, contentsLine, dietaryNeedsLine } from "./contentText";

describe("contentText", () => {
  afterEach(() => i18n.changeLanguage("en"));

  it("lists contents in their order, what comes from animals first", () => {
    expect(contentsInText(["peanuts", "fish", "meat"])).toBe("meat, fish, peanuts");
    expect(contentsLine(["peanuts", "fish"])).toBe("Fish, peanuts");
    expect(contentsLine([])).toBe("");
  });

  it("keeps the capitals of German nouns", async () => {
    await i18n.changeLanguage("de");
    expect(contentsInText(["otherAnimal", "milk"])).toBe("Milch, anderes tierisches Produkt");
    expect(contentName("otherAnimal")).toBe("Anderes tierisches Produkt");
  });

  it("sums up what somebody needs", () => {
    expect(dietaryNeedsLine({ diet: null, avoids: [] })).toBe("");
    expect(dietaryNeedsLine({ diet: "vegetarian", avoids: [] })).toBe("Vegetarian");
    expect(dietaryNeedsLine({ diet: null, avoids: ["nuts", "peanuts"] })).toBe("No nuts, peanuts");
    expect(dietaryNeedsLine({ diet: "vegan", avoids: ["nuts"] })).toBe("Vegan · no nuts");
  });
});
