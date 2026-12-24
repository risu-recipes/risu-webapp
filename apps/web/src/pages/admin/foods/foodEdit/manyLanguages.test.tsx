import { screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { renderWithProviders } from "../../../../test/renderWithProviders";
import { FoodEdit } from "./foodEdit";

const mocks = vi.hoisted(() => ({ getAdminFood: vi.fn(), getFoodNames: vi.fn() }));

vi.mock("../../../../api/foods", () => mocks);
// Languages the app does not have yet: each is one row, named without a text of its own
vi.mock("@risu/shared/foods/foodLanguage", async (importOriginal) => ({ ...(await importOriginal<object>()), foodLanguages: ["en", "de", "es", "fr", "it", "pt"] }));

describe("food page with many languages", () => {
  it("has a row per language: the app's, then the translated ones, then the others", async () => {
    const names = (name: string) => ({ name, plural: name, spellings: [] });
    const food = { id: "onion", names: { en: names("Onion"), it: names("Cipolla"), fr: names("Oignon") }, parent: null, aisle: "produce", units: {}, density: null, nutrition: null, keepsDays: null, source: null, image: null };
    mocks.getAdminFood.mockResolvedValue({ food, status: "own", deleted: false, builtIn: null, parent: null });
    mocks.getFoodNames.mockResolvedValue({ foods: [], ambiguous: {}, hints: {} });
    renderWithProviders(<FoodEdit />, { route: "/admin/foods/onion", path: "/admin/foods/:id" });
    await screen.findByRole("heading", { name: "Onion" });
    expect(screen.getAllByRole("option").map((option) => option.textContent)).toEqual([
      "EnglishOnion",
      "FrenchOignon",
      "ItalianCipolla",
      "GermanNot translated",
      "PortugueseNot translated",
      "SpanishNot translated",
    ]);
  });
});
