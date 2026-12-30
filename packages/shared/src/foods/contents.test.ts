import { describe, expect, it } from "vitest";
import { sortContents, strictestDiet } from "./contents";

describe("strictestDiet", () => {
  it("lets every diet have a food without anything from animals", () => {
    expect(strictestDiet([])).toBe("vegan");
    expect(strictestDiet(["gluten", "soy"])).toBe("vegan");
  });

  it("keeps milk, egg and honey from vegans only", () => {
    for (const content of ["milk", "egg", "honey"] as const) expect(strictestDiet([content])).toBe("vegetarian");
  });

  it("lets only pescetarians have what lives in the water", () => {
    for (const content of ["fish", "crustaceans", "molluscs"] as const) expect(strictestDiet([content, "milk"])).toBe("pescetarian");
  });

  it("fits no diet with meat or gelatine", () => {
    expect(strictestDiet(["meat"])).toBeNull();
    expect(strictestDiet(["fish", "otherAnimal"])).toBeNull();
  });
});

describe("sortContents", () => {
  it("names each once, in the order they are shown in", () => {
    expect(sortContents(["milk", "gluten", "milk"])).toEqual(["gluten", "milk"]);
  });
});
