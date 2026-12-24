import type { SharedRecipe } from "@risu/shared/share";

/** A recipe as someone with its share link gets it: two steps, the second with a picture */
export function makeSharedRecipe(patch: Partial<SharedRecipe> = {}): SharedRecipe {
  return {
    title: "Plum cake",
    description: "",
    language: "en",
    difficulty: 2,
    prepTime: 600,
    cookingTime: 1800,
    amountsTo: { amount: 8, unit: "slices" },
    ingredientCategories: [{ name: "", ingredients: [{ id: "i1", name: "Plums", amount: 500, unit: "g" }] }],
    stepCategories: [{
      name: "",
      steps: [
        { id: "s1", text: "Stone the plums.", ingredientRefs: [] },
        { id: "s2", text: "Bake it.", ingredientRefs: [] },
      ],
    }],
    note: "",
    sources: [],
    owner: { displayName: "Jan" },
    totalTime: 2400,
    createdAt: "2026-12-01T00:00:00.000Z",
    updatedAt: "2026-12-02T00:00:00.000Z",
    coverUrl: "/api/v1/shared/tok/images/cover?v=1",
    coverThumbUrl: "/api/v1/shared/tok/images/cover-thumb?v=1",
    coverPosition: { x: 50, y: 50 },
    stepPictureUrls: { s2: "/api/v1/shared/tok/images/steps/s2?v=1" },
    ingredientFoods: {},
    nutrition: null,
    ...patch,
  };
}
